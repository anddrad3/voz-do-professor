"""Compatibility with the existing owner and member credential formats."""
import base64
import hashlib
import hmac
import re
import secrets
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from runtime import Failure, digest, limit, now, write


def verify_password(value, encoded):
    if not re.fullmatch('[a-f0-9]{64}:[a-f0-9]{128}', encoded):
        return False
    salt, stored = encoded.split(':')
    check = hashlib.scrypt(value.encode(), salt=salt.encode(), n=16384, r=8, p=1, dklen=64)
    return hmac.compare_digest(check.hex(), stored)


def otp(secret, step):
    key = base64.b32decode(secret + '='*(-len(secret) % 8))
    mac = hmac.digest(key, step.to_bytes(8,'big'), 'sha1')
    start = mac[-1] & 15
    return '%06d' % ((int.from_bytes(mac[start:start+4], 'big') & 0x7fffffff) % 1000000)


def second_factor(db, user, code, owner, key, at):
    uid = user['id']
    if owner:
        factor = db.execute("SELECT * FROM admin_factors WHERE user_id=?", (uid,)).fetchone()
        if not factor:
            return False
        secret, previous = factor['secret'], factor['last_step']
        code = re.sub(r'[\s-]', '', code).upper()
        if re.fullmatch('[A-F0-9]{24}', code):
            return db.execute("DELETE FROM admin_recovery WHERE user_id=? AND code_hash=?",
                              (uid, digest(code))).rowcount == 1
    else:
        if not user['mfa_secret']:
            return False
        if not key:
            return False
        raw = base64.urlsafe_b64decode(user['mfa_secret']+'===')
        secret = AESGCM(key).decrypt(raw[:12], raw[12:], ('VDP-member-mfa:'+uid).encode()).decode()
        previous = user['mfa_last_step']
    if not re.fullmatch('[0-9]{6}', code):
        return False
    step = at//30000
    for i in (step, step-1, step+1):
        if i > previous and hmac.compare_digest(otp(secret,i), code):
            sql = ('UPDATE admin_factors SET last_step=? WHERE user_id=? AND last_step<?'
                   if owner else 'UPDATE members SET mfa_last_step=? WHERE id=? AND mfa_last_step<?')
            return db.execute(sql, (i, uid, i)).rowcount == 1
    return False


class Legacy(Exception):
    pass


def login(db, body, owner, ip, key, old=None, device='', headers=None):
    password, code = body.get('password'), body.get('code','')
    fields = {'password','code'} if owner else {'username','password','code'}
    if (body.keys()-fields or not isinstance(password,str) or not isinstance(code,str)
            or len(code)>64 or not 1<=len(password)<=(256 if owner else 128)):
        raise Failure(400,'Dados de acesso inválidos.')
    if owner:
        with write(db):
            db.execute('DELETE FROM admin_login_budget WHERE until<=?',(now(),))
            db.execute('''INSERT INTO admin_login_budget VALUES(1,1,?)
                        ON CONFLICT(id) DO UPDATE SET attempts=attempts+1''',(now()+900000,))
            attempts = db.execute('SELECT attempts FROM admin_login_budget WHERE id=1').fetchone()[0]
        if attempts>6:
            raise Failure(429,'Muitas tentativas. Aguarde 15 minutos.')
        query, args = 'SELECT * FROM admin_users LIMIT 1', ()
    else:
        name = body.get('username')
        if not isinstance(name,str) or not re.fullmatch('[a-z0-9][a-z0-9_.-]{2,39}',name.strip().lower()):
            raise Failure(400,'Usuário inválido.')
        name = name.strip().lower()
        limit(db,'login-ip:'+ip,15,900000)
        limit(db,'login-user:'+name,10,900000)
        query, args = 'SELECT * FROM members WHERE username=?', (name,)
    first = db.execute(query,args).fetchone()
    valid = verify_password(password, first['password'] if first else '0'*64+':'+'0'*128)
    raw, csrf, at = secrets.token_hex(32), secrets.token_hex(32), now()
    token, expires = digest(raw), at+28800000
    with write(db):
        user = db.execute(query,args).fetchone()
        if (not valid or not first or not user or user['id'] != first['id']
                or user['password'] != first['password'] or (not owner and user['status']!='active')):
            raise Failure(401,'Confira a senha e o código do autenticador.')
        if not owner and not user['mfa_secret']:
            raise Legacy(user['id'],digest(user['password']))
        ok=second_factor(db,user,code,owner,key,at)
        if not owner:
            from recovery import redeem
            from onboarding import trust, trusted
            if ok and headers is not None:
                headers.append(trust(db,user['id'],at,device))
            ok=ok or redeem(db,user['id'],code) or (not code and trusted(db,user['id'],device,at))
        if not ok:
            raise Failure(401,'Confira a senha e o código do autenticador.')
        uid = user['id']
        if old:
            logout(db,owner,old)
        if owner:
            db.execute('DELETE FROM admin_login_budget')
            db.execute('DELETE FROM admin_sessions WHERE expires<=?',(at,))
            db.execute('INSERT INTO admin_sessions VALUES(?,?,?,?)',(token,uid,expires,csrf))
            db.execute('INSERT INTO admin_session_activity VALUES(?,?)',(token,at))
        else:
            db.execute('''DELETE FROM member_sessions WHERE token IN
              (SELECT token FROM member_sessions WHERE member_id=? ORDER BY created_at DESC LIMIT -1 OFFSET 4)''',(uid,))
            db.execute('INSERT INTO member_sessions VALUES(?,?,?,?,?,?)',(token,uid,csrf,at,expires,at))
            db.execute("INSERT INTO member_security_events(member_id,event,created_at) VALUES(?,'login',?)",(uid,at))
    return raw


def logout(db,owner,raw):
    table = 'admin_sessions' if owner else 'member_sessions'
    db.execute('DELETE FROM '+table+' WHERE token=?',(digest(raw),))


def session(db,owner,raw,rules,key):
    state = dict(user=None,csrf=None,idleMinutes=rules['defaultIdle'],idleDeadline=None)
    if owner:
        state['secondFactorRequired'] = True
    else:
        state['mfaAvailable'] = bool(key)
        state['recoverySteps'] = True
        state['secureEnrollment'] = True
    if not re.fullmatch('[a-f0-9]{64}',raw):
        return state
    sql = ("""SELECT u.id,u.name,s.csrf,s.expires,a.last_activity FROM admin_sessions s
    JOIN admin_users u ON u.id=s.user_id JOIN admin_session_activity a ON a.token=s.token
    JOIN admin_factors f ON f.user_id=u.id WHERE s.token=?""" if owner else
           """SELECT m.id,m.username,m.mfa_secret,s.csrf,s.expires,s.last_activity FROM member_sessions s
    JOIN members m ON s.member_id=m.id WHERE s.token=? AND m.status='active' AND length(m.mfa_secret)>0""")
    row = db.execute(sql,(digest(raw),)).fetchone()
    if not row:
        return state
    minutes = rules['defaultIdle']
    if owner:
        val = db.execute("SELECT value FROM metadata WHERE key=?",('owner-idle:'+row['id'],)).fetchone()
        if val and val[0] in map(str,rules['idle']):
            minutes = int(val[0])
    deadline = min(row['expires'],row['last_activity']+minutes*60000)
    if deadline<=now():
        return state
    if owner:
        state.update(user=dict(id=row['id'],name=row['name'],role='admin'), absoluteDeadline=row['expires'])
    else:
        accepted=db.execute('SELECT version FROM member_terms WHERE member_id=? AND version=?',(row['id'],rules['terms'])).fetchone()
        place=db.execute('SELECT value FROM metadata WHERE key=?',('registration-city:'+row['id'],)).fetchone()
        state.update(user=dict(id=row['id'],registration=place[0] if place else '',termsVersion=accepted[0] if accepted else None,username=row['username'],mfaEnabled=bool(row['mfa_secret'])),
                     expiresAt=row['expires'])
    state.update(csrf=row['csrf'],idleMinutes=minutes,idleDeadline=deadline)
    return state
