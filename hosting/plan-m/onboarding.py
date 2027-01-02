"""Member-only, cookie-bound enrollment. No transient plaintext secrets in SQLite."""
import base64
import hashlib
import hmac
import json
import re
import secrets
import uuid

from cryptography.hazmat.primitives.ciphers.aead import AESGCM
import accounts
import mailer
import recovery
from runtime import Failure, digest, now, limit, write

DAY=86400000
SETUP='join-v4:'
LOSS='loss-v4:'
DEV='trust-v4:'


def check(valid,message='Etapa inválida ou expirada. Recomece.',status=400):
    if not valid:
        raise Failure(status,message)


def get(db,k):
    row=db.execute('SELECT value FROM metadata WHERE key=?',(k,)).fetchone()
    return json.loads(row[0]) if row else {}


def save(db,k,v):
    db.execute('INSERT OR REPLACE INTO metadata(key,value) VALUES(?,?)',(k,json.dumps(v)))


def delete(db,k):
    db.execute('DELETE FROM metadata WHERE key=?',(k,))


def cleanup(db):
    for prefix in (SETUP,LOSS,DEV):
        db.execute("DELETE FROM metadata WHERE key GLOB ? AND json_extract(value,'$.expires')<=?",(prefix+'*',now()))


def invalidate(db,uid):
    db.execute('DELETE FROM member_sessions WHERE member_id=?',(uid,))
    db.execute("DELETE FROM metadata WHERE key GLOB ? AND json_extract(value,'$.uid')=?",(SETUP+'*',uid))
    db.execute('DELETE FROM metadata WHERE key GLOB ?',(DEV+uid+':*',))
    for prefix in (LOSS,recovery.FLOW):
        delete(db,prefix+uid)


def cookie(name,value,age=0):
    return f'voz_{name}={value}; Path=/api/member; Secure; HttpOnly; SameSite=Strict; Max-Age={age}'


def read(cookies,name):
    k='voz_'+name
    return cookies[k].value if k in cookies else ''


def devices(db,uid):
    rows=db.execute('SELECT value FROM metadata WHERE key GLOB ?',(DEV+uid+':*',))
    return sorted((v for v in map(lambda r:json.loads(r[0]),rows) if v['expires']>now()),key=lambda v:-v['since'])


def trusted(db,uid,device,at):
    return bool(device and get(db,DEV+uid+':'+digest(device)).get('expires',0)>at)


def trust(db,uid,at,old):
    prefix=DEV+uid+':'
    delete(db,prefix+digest(old))
    for v in devices(db,uid)[9:]:
        delete(db,prefix+v['id'])
    token=secrets.token_hex(32)
    save(db,prefix+digest(token),dict(id=digest(token),since=at,expires=at+30*DAY))
    return cookie('device',token,30*86400)


def sign_in(db,body,ip,cfg,rules,cookies,raw,session_cookie):
    headers=[]
    remember=body.pop('trust',False)
    check(isinstance(remember,bool))
    try:
        token=accounts.login(db,body,False,ip,cfg.get('mfaKey'),raw,read(cookies,'device'),headers if remember else None)
    except accounts.Legacy as legacy:
        uid,password_id=legacy.args
        return begin(db,cfg,ip,'legacy',body['username'].strip().lower(),uid=uid,password_id=password_id)
    state=accounts.session(db,False,token,rules,cfg['mfaKey'])
    headers.insert(0,session_cookie(token))
    return 200,state,headers if len(headers)>1 else headers[0]


def new_codes(db,uid):
    codes=[secrets.token_hex(12).upper() for _ in range(8)]
    save(db,recovery.CODES+uid,[digest(c) for c in codes])
    return ['-'.join(re.findall('.{4}',c)) for c in codes]


def secret_value(key,s):
    data=base64.urlsafe_b64decode(s['box'])
    return AESGCM(key).decrypt(data[:12],data[12:],('VDP-member-mfa:'+s['uid']).encode()).decode()


def prepare(key,s):
    secret=base64.b32encode(secrets.token_bytes(20))
    iv=secrets.token_bytes(12)
    data=iv+AESGCM(key).encrypt(iv,secret,('VDP-member-mfa:'+s['uid']).encode())
    s.update(stage='factor',box=base64.urlsafe_b64encode(data).decode())


def view(key,s):
    result=dict(stage=s.get('stage','access'),mode=s.get('mode','signup'),username=s.get('name',''))
    if result['stage']=='factor':
        result['secret']=secret_value(key,s)
    return result


def available(db,mail,name,address):
    check(not db.execute('SELECT 1 FROM members WHERE username=?',(name,)).fetchone(),'Identificador indisponível.',409)
    check(not recovery.address_matches(db,mail,address),'Este e-mail já tem uma conta. Use Esqueci minha senha.',409)


def send(mail,address,value,purpose):
    try:
        mailer.deliver(mail,address,value,purpose)
    except Exception:
        raise Failure(503,'Não foi possível enviar a mensagem. Tente novamente mais tarde.') from None


def begin(db,cfg,ip,mode,name,address='',uid='',password_id=''):
    mail=cfg.get('mail')
    check(cfg.get('mfaKey') and mail and len(mail.get('key',''))>=32,'Cadastro temporariamente indisponível.',503)
    limit(db,'join-addr:'+(address or name),5,3600000)
    limit(db,'join-ip:'+ip,12,3600000)
    limit(db,'mail-global',100,DAY)
    if mode=='signup':
        check(re.fullmatch('[a-z0-9][a-z0-9_.-]{2,39}',name) and len(address)<=254 and mailer.ADDRESS.fullmatch(address),'Confira o identificador e o e-mail.')
        uid=str(uuid.uuid4())
    else:
        found=recovery.find_account(db,mail,name)
        if mode=='legacy':
            check(found and found[0]==uid,'Use Esqueci minha senha com seu e-mail para confirmar o endereço antes de ativar o autenticador.',409)
        uid,address=found or ('','')
    if address:
        limit(db,'join-destination:'+address,6,3600000)
    token=secrets.token_hex(32)
    k=SETUP+digest(token)
    code=f'{secrets.randbelow(100000000):08d}'
    at=now()
    s=dict(stage='code',mode=mode,uid=uid,name=name if mode!='lost' else '',password_id=password_id,
           issued=at,expires=at+DAY if mode=='signup' else at+600000,until=at+600000,
           address=recovery.encrypt(mail,uid,address),proof=recovery.mac(mail,k,code))
    with write(db):
        cleanup(db)
        save(db,k,s)
    if address:
        try:
            send(mail,address,code,'register' if mode=='signup' else 'factor')
        except Failure:
            delete(db,k)
            if mode!='lost':
                raise
    return 200,view(None,s),cookie('setup',token,(s['expires']-at)//1000)


def authenticated(db,raw,uid,rules,key):
    member=accounts.session(db,False,raw,rules,key)['user']
    check(member and member['id']==uid,'Entre de novo para continuar.',401)
    return db.execute('SELECT * FROM members WHERE id=?',(uid,)).fetchone()


def profile(db,op,body,raw,uid,rules,key,device):
    if op in ('swap','codes'):
        limit(db,'reauth:'+uid,6,900000)
    with write(db):
        user=authenticated(db,raw,uid,rules,key)
        cleanup(db)
        if op in ('devices','revoke'):
            if op=='revoke':
                check(isinstance(body.get('id'),str) and re.fullmatch('[0-9a-f]{64}',body['id']))
                delete(db,DEV+uid+':'+body['id'])
                db.execute('DELETE FROM member_sessions WHERE member_id=? AND token<>?',(uid,digest(raw)))
            return 200,dict(devices=[dict(v,current=v['id']==digest(device)) for v in devices(db,uid)],
                            remaining=len(get(db,recovery.CODES+uid))),None
        password=body.get('password')
        code=body.get('code')
        check(isinstance(password,str) and len(password)<=128 and isinstance(code,str) and len(code)<=64
              and accounts.verify_password(password,user['password'])
              and (accounts.second_factor(db,user,code,False,key,now()) or recovery.redeem(db,uid,code)),
              'Confira a senha e o código.',401)
        delete(db,recovery.FLOW+uid)
        if op=='codes':
            return 200,dict(stage='save',codes=new_codes(db,uid)),None
        token=secrets.token_hex(32)
        s=dict(mode='swap',uid=uid,name=user['username'],session=digest(raw),expires=now()+600000)
        prepare(key,s)
        save(db,SETUP+digest(token),s)
        return 200,view(key,s),cookie('setup',token,600)


def verify_email(db,s,k,body,key,mail,rules):
    code=body.get('code')
    check(isinstance(code,str) and re.fullmatch('[0-9]{8}',code) and s['until']>now() and s['uid']
          and hmac.compare_digest(s['proof'],recovery.mac(mail,k,code)),'Código inválido ou vencido.')
    uid=s['uid']
    address=recovery.decrypt(mail,uid,s['address'])
    del s['proof']
    if s['mode']=='signup':
        available(db,mail,s['name'],address)
        password=body.get('password')
        check(mailer.password_valid(password),'Confira os requisitos da senha.')
        salt=secrets.token_hex(32)
        s.update(stage='place',password=salt+':'+hashlib.scrypt(password.encode(),salt=salt.encode(),n=16384,r=8,p=1,dklen=64).hex())
    else:
        user=db.execute("SELECT * FROM members WHERE id=? AND status='active'",(uid,)).fetchone()
        check(user)
        s.update(name=user['username'],expires=now()+600000)
        if s['mode']=='lost':
            loss=get(db,LOSS+uid)
            if not loss or loss['ready']>s['issued']:
                notice=None
                if not loss:
                    notice=secrets.token_hex(32)
                    loss=dict(ready=now()+3*DAY,expires=now()+7*DAY,cancel=digest(notice))
                    save(db,LOSS+uid,loss)
                delete(db,k)
                return dict(stage='wait',ready=loss['ready']),notice
            s.update(request=loss['cancel'],expires=min(s['expires'],loss['expires']))
        else:
            check(not user['mfa_secret'] and s['password_id']==digest(user['password']))
        prepare(key,s)
    save(db,k,s)
    return view(key,s),None


def confirm(db,s,k,code,key,mail,rules,raw,session_cookie):
    uid=s['uid']
    check(isinstance(code,str) and re.fullmatch('[0-9]{6}',code),'Digite os seis números.')
    at=now()
    secret=secret_value(key,s)
    step=at//30000
    matched=next((i for i in (step,step-1,step+1) if hmac.compare_digest(accounts.otp(secret,i),code)),None)
    check(matched is not None,'Código incorreto. Confira a hora do aparelho.')
    headers=[cookie('setup','')]
    if s['mode']=='signup':
        check(s.get('terms')==rules['terms'] and s.get('place'),'Os termos mudaram. Recomece o cadastro.')
        address=recovery.decrypt(mail,uid,s['address'])
        available(db,mail,s['name'],address)
        check(db.execute('SELECT page_count*page_size FROM pragma_page_count(),pragma_page_size()').fetchone()[0]<25165824,
              'Armazenamento indisponível.',503)
        db.execute('INSERT INTO members(id,username,password,created_at,recovery_hash,mfa_secret,mfa_last_step) VALUES(?,?,?,?,?,?,?)',
                   (uid,s['name'],s['password'],at,digest(secrets.token_hex(32)),s['box'],matched))
        db.execute('INSERT INTO metadata VALUES(?,?)',('registration-city:'+uid,s['place']))
        db.execute('INSERT INTO member_terms VALUES(?,?,?)',(uid,rules['terms'],at))
        db.execute('INSERT INTO member_addresses VALUES(?,?)',(uid,recovery.mac(mail,'addr',s['name'],address)))
        recovery.remember(db,mail,uid,address)
        event='registered'
    else:
        user=db.execute("SELECT * FROM members WHERE id=? AND status='active'",(uid,)).fetchone()
        check(user)
        if s['mode']=='swap':
            authenticated(db,raw,uid,rules,key)
            check(s['session']==digest(raw))
        elif s['mode']=='lost':
            loss=get(db,LOSS+uid)
            check(loss and loss['ready']<=at<loss['expires'] and loss['cancel']==s['request'])
            recovery.remember(db,mail,uid,recovery.decrypt(mail,uid,s['address']))
        else:
            check(s['mode']=='legacy' and not user['mfa_secret'] and s['password_id']==digest(user['password']))
        db.execute('UPDATE members SET mfa_secret=?,mfa_last_step=? WHERE id=?',(s['box'],matched,uid))
        invalidate(db,uid)
        headers.extend([cookie('device',''),session_cookie('')])
        event='mfa-replaced'
    delete(db,k)
    db.execute('INSERT INTO member_security_events(member_id,event,created_at) VALUES(?,?,?)',(uid,event,at))
    data=dict(stage='save',mode=s['mode'],codes=new_codes(db,uid))
    if s['mode'] in ('signup','legacy'):
        token=secrets.token_hex(32)
        db.execute('INSERT INTO member_sessions VALUES(?,?,?,?,?,?)',
                   (digest(token),uid,secrets.token_hex(32),at,at+28800000,at))
        data.update(accounts.session(db,False,token,rules,key))
        headers=[session_cookie(token),cookie('setup','')]
    return 200,data,headers


def handle(db,op,body,ip,cfg,rules,cookies,state,raw,session_cookie):
    key=cfg.get('mfaKey')
    mail=cfg.get('mail')
    user=state['user']
    check(key,'Autenticador indisponível.',503)
    if op in ('swap','codes','devices','revoke'):
        check(user,'Entre para continuar.',401)
        return profile(db,op,body,raw,user['id'],rules,key,read(cookies,'device'))
    if op=='cancel':
        limit(db,'cancel:'+ip,10,900000)
        value=body.get('token')
        check(isinstance(value,str) and re.fullmatch('[a-f0-9]{64}',value))
        with write(db):
            row=db.execute("SELECT key FROM metadata WHERE key GLOB ? AND json_extract(value,'$.cancel')=?",
                           (LOSS+'*',digest(value))).fetchone()
            check(row,'Pedido já cancelado ou expirado.')
            uid=row[0][len(LOSS):]
            delete(db,row[0])
            db.execute("DELETE FROM metadata WHERE key GLOB ? AND json_extract(value,'$.uid')=? AND json_extract(value,'$.mode')='lost'",(SETUP+'*',uid))
        return 200,dict(ok=True),None
    if op in ('start','lost'):
        check(not user,'Saia da conta antes de continuar.',409)
        name=body.get('username')
        address=body.get('email','')
        check(isinstance(name,str) and 0<len(name.strip())<=254 and isinstance(address,str),'Informe um identificador ou e-mail.')
        return begin(db,cfg,ip,'signup' if op=='start' else 'lost',name.strip().lower(),address.strip().lower())
    token=read(cookies,'setup')
    k=SETUP+digest(token)
    if op in ('email','confirm'):
        limit(db,k+':'+op,6,900000)
    if op=='resend':
        limit(db,k+':resend',3,3600000)
    notice=None
    with write(db):
        cleanup(db)
        s=get(db,k)
        if s and s['mode']=='swap':
            check(user and s['session']==digest(raw),'Entre de novo para trocar o autenticador.',401)
        if op=='resume':
            return 200,view(key,s),None
        if op=='discard':
            delete(db,k)
            return 200,dict(ok=True),cookie('setup','')
        check(s and ((s['mode']=='swap')==bool(user)))
        if op=='resend' and s['stage']=='code':
            check(s['mode']=='signup' and s['until']-540000<=now(),'Aguarde um minuto ou recomece.')
            check(s['expires']>now()+60000)
            address=recovery.decrypt(mail,s['uid'],s['address'])
            code=f'{secrets.randbelow(100000000):08d}'
            s.update(until=now()+600000,proof=recovery.mac(mail,k,code))
            save(db,k,s)
            result=view(key,s)
        elif op=='email' and s['stage']=='code':
            result,notice=verify_email(db,s,k,body,key,mail,rules)
        elif op=='place' and s['stage']=='place':
            check(body.get('termsVersion')==rules['terms'] and body.get('termsAccepted') is True,'Confira os termos atuais.')
            s.update(place=mailer.registration(body.get('registration')),terms=rules['terms'])
            prepare(key,s)
            save(db,k,s)
            return 200,view(key,s),None
        elif op=='confirm' and s['stage']=='factor':
            return confirm(db,s,k,body.get('code'),key,mail,rules,raw,session_cookie)
        else:
            raise Failure(400,'Etapa inválida. Retome o cadastro.')
    if op=='resend':
        send(mail,address,code,'register')
    if notice:
        try:
            send(mail,recovery.decrypt(mail,s['uid'],s['address']),notice,'cancel')
        except Failure:
            with write(db):
                if get(db,LOSS+s['uid']).get('cancel')==digest(notice):
                    delete(db,LOSS+s['uid'])
            raise
    return 200,result,cookie('setup','') if result['stage']=='wait' else None
