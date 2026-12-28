"""Private staged files, encrypted by parts, without MP4s, profile caches or user accounts."""
from contextlib import closing
import hashlib
import json
import os
from pathlib import Path
import re
import sqlite3
import sys
import tempfile
import zipfile
import zlib
from credentials import restricted,require
from radar import search
from rehearse import decrypt

PART=1048576


def eligible(path):
    return bool(re.fullmatch(r'(?:schools\.sqlite|media/[a-f0-9]{40}\.jpg|instagram/(?:sources/)?[a-f0-9]{64}\.jpg|instagram/sources/[\w-]{1,80}\.json)',path,re.ASCII))


def prepare(root,key,radar,recipient,check,target):
    from check_media import files
    from snapshot import seal
    from cryptography.hazmat.primitives import serialization as ser
    from cryptography.hazmat.primitives.asymmetric.x25519 import X25519PublicKey
    pub=bytes.fromhex(recipient)
    require(hashlib.sha256(pub).hexdigest()[:16]==check)
    public=X25519PublicKey.from_public_bytes(pub).public_bytes(ser.Encoding.PEM,ser.PublicFormat.SubjectPublicKeyInfo)
    private=ser.load_pem_private_key(key.read_bytes(),None)
    index={}
    with zipfile.ZipFile(target,'x') as bundle:
        def add(name,data):
            require(eligible(name) and name not in index and len(data)>0)
            number=len(index)
            index[name]=[number,len(data),hashlib.sha256(data).hexdigest()]
            for part,pos in enumerate(range(0,len(data),PART)):
                bundle.writestr(f'{number}.{part}',seal(data[pos:pos+PART],public))
        for path,data in files(root,'content',private):
            name=str(path.relative_to('shared'))
            if name.startswith('instagram/profile-cache/') or name.endswith('.mp4'):
                continue
            add(name,data)
        digest=hashlib.sha256(radar.read_bytes()).digest()
        for path,data in files(root,'schools',private):
            if path.suffix=='.sqlite' and hashlib.sha256(data).digest()==digest:
                add('schools.sqlite',data)
        require('schools.sqlite' in index)
        bundle.writestr('index',seal(json.dumps(index).encode(),public))
    print('Packed',len(index),'encrypted files. SHA-256',hashlib.sha256(target.read_bytes()).hexdigest())


def install(bundle,stage,private,rules):
    def read(name):
        info=bundle.getinfo(name)
        require(info.compress_type==zipfile.ZIP_STORED and info.file_size<2*PART)
        plain=decrypt(bundle.read(info),private)
        unpack=zlib.decompressobj(31)
        chunk=unpack.decompress(plain,PART+1)
        require(unpack.eof and not unpack.unused_data and len(chunk)<=PART)
        return chunk
    index=json.loads(read('index'))
    require('schools.sqlite' in index and 1<len(index)<=10000)
    require(sum(entry[1] for entry in index.values())<512*PART)
    for name,(number,size,digest) in index.items():
        require(eligible(name) and 0<size<256*PART)
        dest=stage/name
        dest.parent.mkdir(parents=True,exist_ok=True,mode=0o700)
        with dest.open('xb') as fp:
            for part in range((size+PART-1)//PART):
                fp.write(read(f'{number}.{part}'))
            fp.flush()
            os.fsync(fp.fileno())
        sha=hashlib.sha256()
        with dest.open('rb') as fp:
            for block in iter(lambda:fp.read(PART),b''):
                sha.update(block)
        require(dest.stat().st_size==size and digest==sha.hexdigest())
    dbfile=stage/'schools.sqlite'
    with closing(sqlite3.connect(dbfile.as_uri()+'?mode=ro&immutable=1',uri=True)) as db:
        db.execute('PRAGMA trusted_schema=OFF')
        require(db.execute('PRAGMA integrity_check').fetchall()==[('ok',)])
        total=db.execute('SELECT count(*) FROM schools').fetchone()[0]
    states=rules['states']
    require(total>0 and search(dbfile,'metadata',{},states)['total']==total)
    page=search(dbfile,'',dict(scope=['city'],state=['SP'],city=['Franca']),states)
    require(page['items'] and search(dbfile,'item/'+str(page['items'][0]['id']),{},states)==page['items'][0])
    print('OK file integrity, Radar database, Franca and school lookup. Files:',len(index))


def receive(rules):
    folder=Path.cwd()
    require(folder.parent==Path.home().resolve()/'voz-professor-migracao' and
            re.fullmatch('assets-v[1-9][0-9]*',folder.name))
    temporary=folder/'isolated-check'
    private=temporary/'one-use.key'
    destination=folder/'data'
    for path in (folder,temporary,private):
        restricted(path)
    source=folder.parent/('vdp-assets-'+folder.name[8:].zfill(2)+'.enc')
    require(not source.is_symlink() and not destination.exists() and not destination.is_symlink())
    with tempfile.TemporaryDirectory(dir=folder) as tmp, zipfile.ZipFile(source) as bundle:
        stage=Path(tmp)/'data'
        stage.mkdir(mode=0o700)
        install(bundle,stage,private.read_bytes(),rules)
        stage.rename(destination)
    private.unlink()
    temporary.rmdir()
    print('OK private stage, temporary key removed. No public access.')


if __name__=='__main__':
    try:
        folder,key,radar,recipient,check,target=sys.argv[1:]
        prepare(Path(folder),Path(key),Path(radar),recipient,check,Path(target))
    except Exception as err:
        import traceback
        sys.exit('Packaging failed: '+type(err).__name__+' lines '+','.join(str(f.lineno) for f in traceback.extract_tb(err.__traceback__)))
