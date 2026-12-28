"""Read-only validation of an isolated copy against the imported vault and staged assets."""
from contextlib import closing
import base64
import hashlib
import hmac
import json
from pathlib import Path
import sqlite3
import tempfile
import re
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from assets import eligible
from credentials import restricted,require,read_vault,owned_parent
from delivery import preview
from rehearse import open_envelope
from verify import verify
from runtime import features
from reports import statistics
from catalog import catalog


def check(db,private,folder,rules):
    restricted(folder)
    tables=verify(db)
    db.row_factory=sqlite3.Row
    flags=features(db,rules)
    require(catalog(db,{},flags,rules['news'])['items'])
    require(len(statistics(db,rules,flags,{})['timeline'])==12)
    print('OK SQLite, integrity, FK, owner MFA, catalog and annual report. Tables:',len(tables))
    key=base64.b64decode(private['mfa'],validate=True)
    for uid,secret in db.execute("SELECT id,mfa_secret FROM members WHERE coalesce(mfa_secret,'')!=''"):
        cipher=base64.urlsafe_b64decode(secret+'===')
        AESGCM(key).decrypt(cipher[:12],cipher[12:],('VDP-member-mfa:'+uid).encode())
    for uid,blob in db.execute('SELECT member_id,payload FROM classroom_space'):
        cipher=AESGCM(hmac.digest(key,('classroom-v1/'+uid).encode(),'sha256'))
        cipher.decrypt(blob[:12],blob[28:]+blob[12:28],None)
    print('OK no key mismatch in stored member factors or classroom records')
    media=set()
    for row in db.execute("SELECT DISTINCT json_extract(data,'$.image') FROM records WHERE kind='content'"):
        if row[0]:
            media.add('media/'+row[0])
    for row in db.execute("SELECT DISTINCT asset FROM instagram_queue WHERE asset IS NOT NULL AND asset<>''"):
        media.add('instagram/'+row[0].replace('.mp4','.jpg'))
    for name in media:
        require(eligible(name))
        file=folder/name
        restricted(file)
        with file.open('rb') as src:
            require(src.read(2)==b'\xff\xd8')
    print('OK all catalog photos and queue JPEGs including covers:',len(media))
    profile=json.loads(db.execute("SELECT value FROM metadata WHERE key='instagram-profile'").fetchone()[0])
    require(profile['profile']['id']==private['instagram']['userId'])
    for post in profile['posts']:
        preview(db,folder,'/api/admin/instagram/media/'+post['id']+'/image')
    print('OK same Instagram identity. Resolved official post previews:',len(profile['posts']))


def inputs(cred,assets):
    folder=Path.cwd()
    root=Path.home().resolve()/'voz-professor-migracao'
    require(folder.parent==root and re.fullmatch(r'check-v[1-9][0-9]*',folder.name))
    require(re.fullmatch(r'cred-v[1-9][0-9]*',cred) and re.fullmatch(r'assets-v[1-9][0-9]*',assets))
    key=folder/'isolated-check'/'one-use.key'
    owned_parent(root)
    for path in (folder,key.parent,key,root/cred,root/assets,root/assets/'data'):
        restricted(path)
    source=root/('vdp-data-'+folder.name[7:].zfill(2)+'.enc')
    require(not source.is_symlink() and source.is_file() and 0<source.stat().st_size<=48*1024*1024)
    data=open_envelope(source.read_bytes(),key.read_bytes())
    return key,data,read_vault(root/cred/'vault'),root/assets/'data'


def combined(rules,cred='cred-v1',assets='assets-v1'):
    folder=Path.cwd()
    key,data,private,media=inputs(cred,assets)
    with tempfile.TemporaryDirectory(dir=folder) as tmp:
        dbfile=Path(tmp)/'check.sqlite'
        dbfile.write_bytes(data)
        def same():
            require(hashlib.sha256(data).digest()==hashlib.sha256(dbfile.read_bytes()).digest())
        same()
        with closing(sqlite3.connect(dbfile.as_uri()+'?mode=ro&immutable=1',uri=True)) as db:
            db.execute('PRAGMA trusted_schema=OFF')
            check(db,private,media,rules)
        same()
    key.unlink()
    key.parent.rmdir()
    print('OK unchanged bytes; temporary copy and private transport key removed')
