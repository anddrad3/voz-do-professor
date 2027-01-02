"""Recuperação em etapas da conta docente. Nunca usa as credenciais administrativas."""
import base64
import hashlib
import hmac
import json
import os
import re
import secrets
import time

from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from accounts import second_factor
from runtime import Failure, digest, now, limit, write

NOTICE = 'Se existir uma conta com esses dados, o código chega em até 2 minutos'
EXPIRED = 'Código inválido, vencido ou já usado. Solicite outro em Enviar de novo.'
BLOCKED = 'Limite de tentativas. Aguarde 15 min e solicite outro código.'
ADDRESS_KEY = 'mail-v2:'
FLOW = 'reset-v2:'
CODES = 'recovery-codes-v2:'


def mac(mail, *parts):
    raw = json.dumps(parts, separators=(',', ':'), ensure_ascii=False).encode()
    return hmac.digest(mail['key'].encode(), raw, 'sha256').hex()


def encrypt(mail, uid, address):
    box = AESGCM(bytes.fromhex(mac(mail, 'mail-encryption-v2')))
    nonce = os.urandom(12)
    data = box.encrypt(nonce, address.encode(), (ADDRESS_KEY+uid).encode())
    return base64.urlsafe_b64encode(nonce+data).decode()


def decrypt(mail, uid, stored):
    box = AESGCM(bytes.fromhex(mac(mail, 'mail-encryption-v2')))
    raw = base64.urlsafe_b64decode(stored)
    return box.decrypt(raw[:12], raw[12:], (ADDRESS_KEY+uid).encode()).decode()


def remember(db, mail, uid, address):
    db.execute('INSERT OR REPLACE INTO metadata(key,value) VALUES(?,?)',
               (ADDRESS_KEY+uid, encrypt(mail,uid,address)))


def remove(db, uid):
    db.execute('DELETE FROM metadata WHERE key IN (?,?,?)',
               (FLOW+uid, ADDRESS_KEY+uid, CODES+uid))


def address_matches(db,mail,email):
    rows=db.execute('''SELECT m.id,m.username,a.fingerprint FROM members m
                       JOIN member_addresses a ON m.id=a.member_id''')
    return [r['id'] for r in rows if hmac.compare_digest(r['fingerprint'],mac(mail,'addr',r['username'],email))]


def find_account(db, mail, identifier):
    # As contas antigas têm apenas a assinatura conjunta de nome e endereço.
    sql = """SELECT m.id,m.username,a.fingerprint,k.value FROM members m
             JOIN member_addresses a ON m.id=a.member_id
             LEFT JOIN metadata k ON k.key=?||m.id WHERE m.status='active'"""
    if '@' not in identifier:
        row = db.execute(sql+' AND m.username=?',(ADDRESS_KEY,identifier)).fetchone()
        if row and row['value']:
            email = decrypt(mail,row['id'],row['value'])
            if hmac.compare_digest(row['fingerprint'],mac(mail,'addr',identifier,email)):
                return row['id'],email
        return None
    matches=address_matches(db,mail,identifier)
    if len(matches)==1 and db.execute("SELECT 1 FROM members WHERE id=? AND status='active'",(matches[0],)).fetchone():
        return matches[0],identifier
    return None


def budget(db,scope,maximum,span=900000):
    try:
        limit(db,'recovery:'+scope,maximum,span)
    except Failure as err:
        if err.status!=429:
            raise
        raise Failure(429,'Muitas tentativas. Aguarde '+str(span//60000)+' min antes de tentar novamente.') from None


def save(db,uid,state):
    db.execute('INSERT OR REPLACE INTO metadata(key,value) VALUES(?,?)',
               (FLOW+uid,json.dumps(state,separators=(',',':'))))


def start(db,mail,identifier,ip,send):
    from mailer import ADDRESS
    started=time.monotonic()
    ident=identifier.strip().lower().lstrip('@') if isinstance(identifier,str) else ''
    if len(ident)>254 or not (ADDRESS.fullmatch(ident) or re.fullmatch('[a-z0-9][a-z0-9_.-]{2,39}',ident)):
        raise Failure(400,'Use o identificador ou o e-mail da conta.')
    budget(db,'request-ip:'+ip,10)
    budget(db,'request-name:'+mac(mail,'name',ident),4)
    budget(db,'request-minute:'+mac(mail,'name',ident),1,60000)
    limit(db,'mail-global',100,86400000)
    found=find_account(db,mail,ident)
    ticket=secrets.token_urlsafe(32)
    with write(db):
        db.execute("DELETE FROM metadata WHERE key GLOB 'reset-v2:*' AND json_extract(value,'$.expires')<=?",(now(),))
    if found:
        uid,email=found
        try:
            budget(db,'request-user:'+uid,4)
            budget(db,'account-minute:'+uid,1,60000)
        except Failure:
            # Mesmo retorno para aliases e contas ausentes. Nunca revelar o vínculo.
            found=None
    if found:
        code=f'{secrets.randbelow(100000000):08d}'
        state=dict(stage='email',expires=now()+900000,tries=0,ticket=digest(ticket),
                   code=mac(mail,'reset',uid,ticket,code),address=encrypt(mail,uid,email))
        with write(db):
            # A new request must not replace a cooling-down flow, including via an alias.
            locked=db.execute("""SELECT 1 FROM metadata WHERE key=?
                    AND json_extract(value,'$.stage')='blocked'
                    AND json_extract(value,'$.expires')>?""",(FLOW+uid,now())).fetchone()
            if not locked and db.execute("SELECT 1 FROM members WHERE id=? AND status='active'",(uid,)).fetchone():
                save(db,uid,state)
            else:
                found=None
        if found:
            try:
                send(mail,email,code,'reset')
            except Exception:
                db.execute("""DELETE FROM metadata WHERE key=? AND json_extract(value,'$.ticket')=?""",
                           (FLOW+uid,digest(ticket)))
    # Equal response floor for local delivery and missing accounts.
    time.sleep(max(0,1.25-(time.monotonic()-started)))
    return 202,dict(message=NOTICE,ticket=ticket),None


def redeem(db,uid,code):
    code=re.sub(r'[\s-]','',code).upper()
    if not re.fullmatch('[A-F0-9]{24}',code):
        return False
    row=db.execute('SELECT value FROM metadata WHERE key=?',(CODES+uid,)).fetchone()
    hashes=json.loads(row[0]) if row else []
    fingerprint=digest(code)
    if fingerprint not in hashes:
        return False
    hashes.remove(fingerprint)
    db.execute('UPDATE metadata SET value=? WHERE key=?',(json.dumps(hashes),CODES+uid))
    return True


def handle(db,step,body,ip,cfg,send):
    from mailer import password_valid
    mail=cfg.get('mail')
    if not mail or len(mail.get('key',''))<32:
        raise Failure(503,'Recuperação temporariamente indisponível.')
    if step=='request' and set(body)=={'identifier'}:
        return start(db,mail,body['identifier'],ip,send)
    field={'email':'code','factor':'code','password':'password'}.get(step)
    if (not field or set(body)!={'ticket',field} or not isinstance(body['ticket'],str)
            or not re.fullmatch('[a-zA-Z0-9_-]{43}',body['ticket']) or not isinstance(body[field],str)):
        raise Failure(400,'Reinicie a recuperação.')
    ticket=body['ticket']
    value=body[field]
    if step=='password' and not password_valid(value):
        raise Failure(400,'Use de 8 a 128 caracteres com maiúscula, minúscula, número e símbolo.')
    if step!='password' and len(value)>64:
        raise Failure(400,EXPIRED)
    budget(db,'verify-ip:'+ip,32)
    q="""SELECT key,value FROM metadata WHERE key GLOB 'reset-v2:*'
         AND json_extract(value,'$.ticket')=?"""
    target=db.execute(q,(digest(ticket),)).fetchone()
    if not target:
        raise Failure(400,EXPIRED)
    uid=target['key'][len(FLOW):]
    budget(db,'verify-user:'+uid,16)
    valid=False
    with write(db):
        row=db.execute(q,(digest(ticket),)).fetchone()
        user=db.execute("SELECT * FROM members WHERE id=? AND status='active'",(uid,)).fetchone()
        if not user or not row or row['key']!=FLOW+uid:
            raise Failure(400,EXPIRED)
        state=json.loads(row['value'])
        if state['stage']=='blocked' and state['expires']>now():
            raise Failure(429,BLOCKED)
        if state['expires']<=now() or state['stage']!=step or state['tries']>=5:
            raise Failure(400,EXPIRED)
        if step=='email':
            valid=bool(re.fullmatch('[0-9]{8}',value)) and hmac.compare_digest(
                state['code'],mac(mail,'reset',uid,ticket,value))
            next_step='factor' if user['mfa_secret'] else 'password'
        elif step=='factor':
            valid=bool(user['mfa_secret']) and (second_factor(db,user,value,False,cfg.get('mfaKey'),now())
                                                     or redeem(db,uid,value))
            next_step='password'
        else:
            if state['factor']!=digest(user['mfa_secret'] or ''):
                raise Failure(400,'Autenticador alterado. Reinicie a recuperação.')
            email=decrypt(mail,uid,state['address'])
            salt=secrets.token_hex(32)
            encoded=salt+':'+hashlib.scrypt(value.encode(),salt=salt.encode(),n=16384,r=8,p=1,dklen=64).hex()
            db.execute('UPDATE members SET password=?,recovery_hash=? WHERE id=?',
                       (encoded,digest(secrets.token_hex(32)),uid))
            db.execute('DELETE FROM member_sessions WHERE member_id=?',(uid,))
            db.execute('DELETE FROM member_mfa_pending WHERE member_id=?',(uid,))
            db.execute('DELETE FROM metadata WHERE key=?',(FLOW+uid,))
            remember(db,mail,uid,email)
            db.execute('INSERT INTO member_security_events(member_id,event,created_at) VALUES(?,?,?)',
                       (uid,'password-reset',now()))
            valid=True
        if not valid:
            state['tries']+=1
            if state['tries']>=5:
                # Retain only the ticket hash and cooldown, never a reusable challenge.
                state=dict(stage='blocked',expires=now()+900000,tries=5,ticket=state['ticket'])
            save(db,uid,state)
        elif step!='password':
            token=secrets.token_urlsafe(32)
            state.pop('code',None)
            state.update(stage=next_step,tries=0,ticket=digest(token),factor=digest(user['mfa_secret'] or ''))
            save(db,uid,state)
    if not valid:
        if state['tries']>=5:
            raise Failure(429,BLOCKED)
        raise Failure(400,EXPIRED if step=='email' else 'Código do autenticador ou de recuperação inválido.')
    if step!='password':
        return 200,dict(ticket=token,stage=next_step),None
    try:
        send(mail,email,None,'changed')
    except Exception:
        return 200,dict(ok=True,notified=False),None
    return 200,dict(ok=True,notified=True),None
