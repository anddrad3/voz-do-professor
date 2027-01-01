"""Private data is scoped to the authenticated member, including optimistic revisions."""
import base64
import hmac
import json
import re
import secrets
from datetime import datetime, timezone
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from cryptography.hazmat.primitives.serialization import load_der_public_key
from cryptography.hazmat.primitives.asymmetric import ec
from runtime import Failure, now


def guard(ok,status=400):
    if not ok:
        raise Failure(status,{404:'Item indisponível.',409:'O item mudou. Reabra antes de salvar.',
                       429:'Limite atingido.',503:'Serviço indisponível.'}.get(status,'Dados inválidos.'))


def encoded(value,lo,hi):
    guard(isinstance(value,str) and lo<=len(value)<=hi and re.fullmatch('[a-zA-Z0-9_-]+',value))


def envelope(value,context=None):
    guard(isinstance(value,dict) and value.get('version')==1)
    keys={'version','iv','salt','ciphertext'}
    if context:
        keys.update(['algorithm','ephemeral','context'])
        guard(value.get('algorithm')=='ECDH-P256-HKDF-SHA256-A256GCM' and value.get('context')==context)
        encoded(value.get('ephemeral'),120,124)
        encoded(value.get('ciphertext'),23,120024)
    else:
        keys.add('iterations')
        guard(value.get('iterations')==600000)
        encoded(value.get('ciphertext'),100,1024)
    guard(set(value)==keys)
    encoded(value['salt'],43,43)
    encoded(value['iv'],16,16)
    return json.dumps(value,separators=(',',':'))


def space(db,method,user,body,master):
    uid=user['id']
    guard(master,503)
    cipher=AESGCM(hmac.digest(master,('classroom-v1/'+uid).encode(),'sha256'))
    current=db.execute('SELECT * FROM classroom_space WHERE member_id=?',(uid,)).fetchone()
    revision=current['revision'] if current else 0
    if method=='GET':
        blob=current['payload'] if current else None
        payload=cipher.decrypt(blob[:12],blob[28:]+blob[12:28],None).decode() if current else None
        return 200,dict(revision=revision,payload=payload,legacy=bool(user['public_key']))
    guard(method=='PUT' and set(body)=={'payload','revision','favorites'})
    guard(type(body['revision'])==int and body['revision']==revision,409)
    text,ids=body['payload'],body['favorites']
    guard(isinstance(text,str) and 2<=len(text.encode())<=560000 and type(ids)==list and len(ids)<=100)
    guard(all(isinstance(x,str) and 1<=len(x)<=160 for x in ids))
    iv=secrets.token_bytes(12)
    sealed=cipher.encrypt(iv,text.encode(),None)
    db.execute('INSERT OR REPLACE INTO classroom_space VALUES(?,?,?)',(uid,iv+sealed[-16:]+sealed[:-16],revision+1))
    db.execute('DELETE FROM classroom_saves WHERE member_id=?',(uid,))
    db.executemany("""INSERT OR IGNORE INTO classroom_saves SELECT ?,id FROM records
       WHERE id=? AND kind='content' AND status='published' AND demo=0""",[(uid,x) for x in set(ids)])
    return 200,dict(revision=revision+1)


def handle(db,method,action,body,identity,flags,master,rules,inbox_path):
    uid=identity['id']
    user=db.execute("SELECT * FROM members WHERE id=? AND status='active'",(uid,)).fetchone()
    guard(user,401)
    if method in ('PUT','POST') and not action.endswith('/withdraw'):
        guard(db.execute('SELECT page_count*page_size FROM pragma_page_count(),pragma_page_size()').fetchone()[0]<25165824,503)
    if action=='space':
        return space(db,method,user,body,master)
    if action=='comment' and method=='POST':
        from community import comment
        return comment(db,uid,body,flags)
    if action=='keys':
        if method=='GET':
            return 200,dict(publicKey=user['public_key'],backup=json.loads(user['key_backup'] or 'null'))
        guard(method=='POST' and set(body)=={'publicKey','backup'})
        encoded(body['publicKey'],120,124)
        public=load_der_public_key(base64.urlsafe_b64decode(body['publicKey']+'==='))
        guard(isinstance(public,ec.EllipticCurvePublicKey) and isinstance(public.curve,ec.SECP256R1))
        guard(not user['public_key'],409)
        db.execute('UPDATE members SET public_key=?,key_backup=? WHERE id=?',
                   (body['publicKey'],envelope(body['backup']),uid))
        return 200,dict(ok=True)
    if action=='vault' and method=='GET':
        return 200,[dict(r) for r in db.execute("""SELECT id,revision,updated_at FROM member_vault
          WHERE member_id=? ORDER BY updated_at DESC LIMIT 200""",(uid,))]
    if action=='submissions' and method=='GET':
        return 200,[dict(r) for r in db.execute("""SELECT id,status,created_at,reviewed_at,
          (SELECT r.id FROM records r WHERE r.id=member_submissions.record_id
           AND r.kind='story' AND r.status='published' AND r.demo=0) AS record_id,note
          FROM member_submissions WHERE member_id=? ORDER BY created_at DESC LIMIT 50""",(uid,))]
    if action=='inbox-key' and method=='GET':
        from moderation import identity as inbox_identity
        return 200,inbox_identity(db,inbox_path)[1]
    match=re.fullmatch(r'(vault|submissions)/([a-fA-F0-9]{8}-(?:[a-fA-F0-9]{4}-){3}[a-fA-F0-9]{12})(/withdraw)?',action)
    guard(match,404)
    kind,item,withdraw=match.groups()
    if kind=='vault' and not withdraw:
        old=db.execute('SELECT id,envelope,revision,updated_at FROM member_vault WHERE member_id=? AND id=?',(uid,item)).fetchone()
        if method=='GET':
            guard(old,404)
            return 200,dict(dict(old),envelope=json.loads(old['envelope']))
        if method=='DELETE':
            guard(old,404)
            db.execute('DELETE FROM member_vault WHERE member_id=? AND id=?',(uid,item))
            return 200,dict(ok=True)
        guard(method=='PUT' and set(body)=={'revision','envelope'} and user['public_key'])
        rev=old['revision'] if old else 0
        guard(type(body['revision'])==int and body['revision']==rev,409)
        value=envelope(body['envelope'],f'member:{uid}:item:{item}')
        size,n=db.execute('SELECT coalesce(sum(length(envelope)),0),count(*) FROM member_vault WHERE member_id=? AND id<>?',(uid,item)).fetchone()
        guard(size+len(value)<=512000 and n<200,409)
        db.execute('INSERT OR REPLACE INTO member_vault(member_id,id,envelope,revision,updated_at) VALUES(?,?,?,?,?)',
                   (uid,item,value,rev+1,now()))
        return 200,dict(id=item,revision=rev+1)
    guard(kind=='submissions' and method=='POST',404)
    if withdraw:
        entry=db.execute('SELECT * FROM member_submissions WHERE member_id=? AND id=?',(uid,item)).fetchone()
        guard(entry,404)
        guard(entry['status'] in ('pending','approved'),409)
        db.execute("UPDATE member_submissions SET status='withdrawn',envelope='null',reviewed_at=? WHERE member_id=? AND id=?",(now(),uid,item))
        if entry['record_id']:
            at=datetime.now(timezone.utc).isoformat(timespec='milliseconds').replace('+00:00','Z')
            db.execute("UPDATE records SET status='draft',updated_at=? WHERE id=? AND kind='story'",(at,entry['record_id']))
            db.execute("INSERT INTO revisions(record_id,actor,action,data,created_at) VALUES(?,?,'consent-withdrawn','{}',?)",
                       (entry['record_id'],'member:'+uid,at))
        return 200,dict(ok=True)
    guard(flags['voice'],403)
    from moderation import identity as inbox_identity, open_story
    from community import checked_story
    key,inbox=inbox_identity(db,inbox_path)
    guard(set(body)=={'keyId','envelope'} and inbox and body['keyId']==inbox['keyId'],409)
    value=envelope(body['envelope'],f"submission:{uid}:{item}:{body['keyId']}")
    guard(db.execute('SELECT count(*) FROM member_submissions WHERE member_id=? AND created_at>?',(uid,now()-86400000)).fetchone()[0]<3,429)
    guard(not db.execute('SELECT 1 FROM member_submissions WHERE id=?',(item,)).fetchone(),409)
    checked_story(open_story(key,body['envelope'],uid,item),rules)
    db.execute('INSERT INTO member_submissions(id,member_id,envelope,created_at) VALUES(?,?,?,?)',(item,uid,value,now()))
    return 201,dict(id=item,status='pending')
