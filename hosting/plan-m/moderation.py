"""Private moderation key and audited opening. No credentials in public responses."""
import base64
import hashlib
import json
import os
from cryptography.hazmat.primitives import hashes, serialization as ser
from cryptography.hazmat.primitives.asymmetric import ec
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from cryptography.hazmat.primitives.kdf.hkdf import HKDF
from runtime import Failure, now


def encode(raw):
    return base64.urlsafe_b64encode(raw).decode('ascii').rstrip('=')


def decode(text):
    raw=base64.b64decode(text+'='*(-len(text)%4),altchars=b'-_',validate=True)
    if encode(raw)!=text:
        raise ValueError()
    return raw


def public(key):
    spki=key.public_key().public_bytes(ser.Encoding.DER,ser.PublicFormat.SubjectPublicKeyInfo)
    value=encode(spki)
    return dict(publicKey=value,keyId=hashlib.sha256(value.encode()).hexdigest())


def provision(app):
    """One-time private CLI, deliberately refuses to replace an existing key."""
    from credentials import restricted
    from snapshot import seal
    restricted(app)
    restricted(app.parent)
    directory=app.parent/'moderation-v2'
    key=ec.generate_private_key(ec.SECP256R1())
    raw=key.private_bytes(ser.Encoding.DER,ser.PrivateFormat.PKCS8,ser.NoEncryption())
    reserve=seal(raw,(app/'backup-public.pem').read_bytes())
    directory.mkdir(mode=0o700)
    for name,data in [('restore.enc',reserve),('secret.env',b'VDP_MODERATION_KEY='+encode(raw).encode()+b'\n')]:
        with os.fdopen(os.open(directory/name,os.O_CREAT|os.O_EXCL|os.O_WRONLY,0o600),'wb') as stream:
            stream.write(data)
            stream.flush()
            os.fsync(stream.fileno())
    loaded=load_key(directory/'secret.env')
    if public(loaded)!=public(key):
        raise ValueError('Verification failed')
    return public(key)['keyId']


def load_key(path):
    try:
        if not path:
            raise ValueError()
        if os.name=='posix':
            from credentials import restricted
            restricted(path.parent)
            restricted(path)
        name,_,value=path.read_text('ascii').strip().partition('=')
        if name!='VDP_MODERATION_KEY' or len(value)>512:
            raise ValueError()
        key=ser.load_der_private_key(decode(value),password=None)
        if not isinstance(key,ec.EllipticCurvePrivateKey) or not isinstance(key.curve,ec.SECP256R1):
            raise ValueError()
        return key
    except Exception:
        raise Failure(503,'Caixa indisponível. A chave de leitura precisa ser conferida.') from None


def identity(db,path):
    key=load_key(path)
    info=public(key)
    pin=db.execute("SELECT value FROM metadata WHERE key='moderation-v2-id'").fetchone()
    if pin and pin[0]!=info['keyId']:
        raise Failure(503,'A chave da caixa mudou. Preserve os envios.')
    if not pin:
        # Checked under the CGI write lock. A late legacy submission must block activation.
        if db.execute("""SELECT 1 FROM member_submissions WHERE status='pending'
                      OR coalesce(envelope,'null')!='null' LIMIT 1""").fetchone():
            raise Failure(409,'Há relatos anteriores. Migre a caixa antes de continuar.')
        db.execute("INSERT INTO metadata VALUES('moderation-v2-id',?)",(info['keyId'],))
    return key,info


def open_story(key,env,member,uid):
    try:
        context='submission:'+member+':'+uid+':'+public(key)['keyId']
        if env['context']!=context or env['version']!=1 or env['algorithm']!='ECDH-P256-HKDF-SHA256-A256GCM':
            raise ValueError()
        source=ser.load_der_public_key(decode(env['ephemeral']))
        if not isinstance(source,ec.EllipticCurvePublicKey) or not isinstance(source.curve,ec.SECP256R1):
            raise ValueError()
        secret=key.exchange(ec.ECDH(),source)
        derived=HKDF(hashes.SHA256(),32,decode(env['salt']),('VDP-vault-v1|'+context).encode()).derive(secret)
        raw=AESGCM(derived).decrypt(decode(env['iv']),decode(env['ciphertext']),context.encode())
        return json.loads(raw.decode('utf8'))
    except Exception:
        raise Failure(400,'Não foi possível validar o relato. Nenhum dado foi alterado.') from None


def log_event(db,actor,uid,action):
    db.execute('INSERT INTO member_security_events(member_id,event,created_at) VALUES(NULL,?,?)',
               (json.dumps(['moderation-v2',actor,uid,action],separators=(',',':')),now()))
