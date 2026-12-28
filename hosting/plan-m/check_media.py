"""Read only the offline, encrypted preflight. No extraction, values or paths in output."""
import base64
import gzip
import hashlib
import io
import json
from pathlib import Path, PurePosixPath
import sqlite3
import sys
import tarfile
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric.x25519 import X25519PrivateKey, X25519PublicKey
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from cryptography.hazmat.primitives.kdf.hkdf import HKDF
from rehearse import CONTEXT


def envelope(path,private):
    if path.is_symlink() or path.stat().st_size>48*1024*1024:
        raise ValueError()
    obj=json.loads(path.read_bytes())
    def decode(name):
        return base64.b64decode(obj[name],validate=True)
    pub=serialization.load_der_public_key(decode('ephemeral'))
    if obj.get('version')!=1 or not isinstance(pub,X25519PublicKey) or len(decode('tag'))!=16:
        raise ValueError()
    secret=HKDF(hashes.SHA256(),32,decode('salt'),CONTEXT).derive(private.exchange(pub))
    return AESGCM(secret).decrypt(decode('iv'),decode('data')+decode('tag'),CONTEXT)


def files(root,name,private):
    meta=json.loads((root/(name+'.json')).read_bytes())
    if not 1<=len(meta['chunks'])<=64:
        raise ValueError()
    buf=io.BytesIO()
    for i,item in enumerate(meta['chunks']):
        if item!=f'{name}.{i}.enc':
            raise ValueError()
        buf.write(envelope(root/item,private))
    if buf.tell()!=meta['size'] or hashlib.sha256(buf.getbuffer()).hexdigest()!=meta['sha256']:
        raise ValueError()
    buf.seek(0)
    with tarfile.open(fileobj=buf,mode='r|gz') as archive:
        for member in archive:
            path=PurePosixPath(member.name)
            if not member.isfile():
                continue
            if path.is_absolute() or '..' in path.parts or member.size>256*1024*1024:
                raise ValueError()
            with archive.extractfile(member) as fp:
                yield path,fp.read()


def check(root,key,radar):
    private=serialization.load_pem_private_key(key.read_bytes(),password=None)
    if not isinstance(private,X25519PrivateKey):
        raise ValueError()
    with gzip.GzipFile(fileobj=io.BytesIO(envelope(root/'latest.sqlite.gz.enc',private))) as zipped:
        data=bytearray(zipped.read(67108865))
    if len(data)>67108864 or data[:16]!=b'SQLite format 3\0':
        raise ValueError()
    data[18:20]=bytes([1,1])
    db=sqlite3.connect(':memory:')
    db.deserialize(bytes(data))
    data.clear()
    db.execute('PRAGMA trusted_schema=OFF')
    db.execute('PRAGMA query_only=ON')
    site=set()
    instagram=set()
    empty_cache=0
    for path,raw in files(root,'content',private):
        if path.parent==PurePosixPath('shared/instagram/profile-cache') and not raw:
            empty_cache+=1
            continue
        if path.suffix=='.jpg' and (not raw.startswith(b'\xff\xd8') or not raw.endswith(b'\xff\xd9')):
            raise ValueError()
        if path.suffix=='.mp4' and raw[4:8]!=b'ftyp':
            raise ValueError()
        if path.parent==PurePosixPath('shared/media'):
            site.add(path.name)
        if path.parts[:2]==('shared','instagram'):
            instagram.add(str(path.relative_to('shared/instagram')))
    expected={r[0] for r in db.execute("""SELECT DISTINCT json_extract(data,'$.image') FROM records
        WHERE kind='content' AND coalesce(json_extract(data,'$.image'),'')<>''""")}
    assets={r[0] for r in db.execute("SELECT DISTINCT asset FROM instagram_queue WHERE asset IS NOT NULL AND asset<>''")}
    covers={name[:-4]+'.jpg' for name in assets if name.endswith('.mp4')}
    row=db.execute("SELECT value FROM metadata WHERE key='instagram-profile'").fetchone()
    profile=json.loads(row[0]) if row else {}
    urls=[(profile.get('profile') or {}).get('profile_picture_url')]
    urls.extend(post.get('thumbnail_url' if post.get('media_type')=='VIDEO' else 'media_url')
                for post in profile.get('posts',[]))
    previews={'profile-cache/'+hashlib.sha256(url.encode()).hexdigest()+'.jpg' for url in urls if url}
    failures=0
    print('Arquivos vazios no cache de perfil, excluídos da contagem',empty_cache)
    print('Prévias do perfil que dependem de nova leitura oficial',len(previews-instagram),'de',len(previews))
    by_id={ref:asset for ref,asset in db.execute(
        "SELECT media_id,asset FROM instagram_queue WHERE status='published' AND asset IS NOT NULL AND media_id IS NOT NULL")}
    posts=profile.get('posts',[])
    available=sum(by_id.get(post.get('id'),'').replace('.mp4','.jpg') in instagram for post in posts)
    print('Publicações do perfil com prévia local pelo identificador oficial',available,'de',len(posts))
    for label,needed,found in [('Fotos do catálogo',expected,site),('Arquivos da fila',assets,instagram),
                               ('Capas dos Reels',covers,instagram)]:
        missing=len(needed-found)
        print(label,len(needed),'ausentes',missing)
        failures+=missing
    digest=hashlib.sha256(radar.read_bytes()).digest()
    matches=sum(1 for path,data in files(root,'schools',private)
                if path.suffix=='.sqlite' and hashlib.sha256(data).digest()==digest)
    print('Radar idêntico ao arquivo de referência',matches==1)
    db.close()
    return failures==0 and matches==1


if __name__=='__main__':
    try:
        if not check(*map(Path,sys.argv[1:])):
            sys.exit('Divergências de mídia. Não realizar a troca.')
    except Exception:
        sys.exit('Ensaio incompleto. Confira as cópias e os pré-requisitos.')
