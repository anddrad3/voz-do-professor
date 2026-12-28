"""Build an inactive private release. No HTTP listener, public writes or network calls."""
from contextlib import closing
from pathlib import Path
import hashlib
import io
import json
import os
import re
import secrets
import shutil
import sqlite3
import sys
import tempfile
import zipfile
from assets import eligible
from combined import check,inputs
from credentials import ORIGIN,require,restricted,web_config,owned_parent
from delivery import serve
from runtime import connect,Failure
from site_probe import stage,PAGES
from web import dispatch


def checksum(file):
    digest=hashlib.sha256()
    with file.open('rb') as stream:
        for block in iter(lambda:stream.read(1024*1024),b''):
            digest.update(block)
    return digest.digest()


def copy_checked(source,dest):
    dest.parent.mkdir(mode=0o700,parents=True,exist_ok=True)
    with source.open('rb') as src,dest.open('xb') as out:
        shutil.copyfileobj(src,out,1024*1024)
        out.flush()
        os.fsync(out.fileno())
    restricted(dest)
    require(checksum(source)==checksum(dest))


def smoke(app,root,rules):
    # Only the scratch database receives rate counters. Never touch the staged database.
    with tempfile.TemporaryDirectory(dir=root) as tmp:
        scratch=Path(tmp)/'test.sqlite'
        copy_checked(app/'portal.sqlite',scratch)
        cfg=web_config(app,root)
        require(not cfg['admin'] and 'ai' not in cfg and 'mail' not in cfg)
        env=dict(HTTPS='on',HTTP_HOST=ORIGIN[8:],REQUEST_METHOD='GET',REMOTE_ADDR='127.0.0.1')
        with closing(connect(scratch)) as db:
            for path in ('health','config','catalog/content','statistics','member/session'):
                status,data,cookie=dispatch(db,rules,cfg,dict(env,REQUEST_URI='/api/'+path),io.BytesIO())
                require(status==200 and not cookie)
                if path=='member/session':
                    require(not data['user'])
                if path=='config':
                    require(not any(data['ai'].values()))
            for path in ['/','/leitura','/formularios/voz-do-professor.pdf','/guias/guia-voz-do-professor.pdf']:
                response=serve(db,rules,cfg,dict(env,REQUEST_URI=path),app)
                require(response.startswith(b'Status: 200'))
                if path.endswith('.pdf'):
                    require(b'\r\n\r\n%PDF-' in response)
            for name in ('HTTP_HOST','HTTPS'):
                try:
                    dispatch(db,rules,cfg,dict(env,REQUEST_URI='/api/health',**{name:''}),io.BytesIO())
                except Failure as err:
                    require(err.status==403)
                else:
                    raise ValueError()
    print('OK isolated request simulation, 5 APIs, 2 pages, 2 PDFs and host/HTTPS checks')


def build(app,root,rules,package,cred,assets):
    key,data,private,media=inputs(cred,assets)
    file=app/'portal.sqlite'
    with file.open('xb') as out:
        out.write(data)
        out.flush()
        os.fsync(out.fileno())
    expected=hashlib.sha256(data).digest()
    del data
    require(checksum(file)==expected)
    for src in media.rglob('*'):
        restricted(src)
        if src.is_dir():
            continue
        name=src.relative_to(media).as_posix()
        require(src.is_file() and eligible(name))
        copy_checked(src,app/name)
    with closing(sqlite3.connect(file.as_uri()+'?mode=ro&immutable=1',uri=True)) as db:
        db.execute('PRAGMA trusted_schema=OFF')
        check(db,private,app,rules)
    (app/'backup-public.pem').write_text(private['backup'],encoding='ascii')
    copy_checked(package,app/'portal.zip')
    static=app/'static'
    static.mkdir()
    with zipfile.ZipFile(app/'portal.zip') as archive:
        require(archive.testzip() is None)
        stage(archive,app,static,'voz-'+secrets.token_hex(12)+'.cgi')
    require(all((app/'pages'/name).is_file() for name in PAGES))
    settings=app/'settings.json'
    config=dict(origin=ORIGIN,credentials=cred,active=True,mail=False,admin=False,ai=False)
    # The temporary directory has no CGI or public link. Close the gate before rename.
    settings.write_text(json.dumps(config))
    try:
        smoke(app,root,rules)
    finally:
        settings.write_text(json.dumps(dict(config,active=False)))
    try:
        web_config(app,root)
    except ValueError:
        pass
    else:
        raise ValueError()
    require(checksum(file)==expected)
    key.unlink()
    key.parent.rmdir()
    print('OK sealed copy unchanged, temporary key removed, release inactive')


def run(rules,action,version,cred,assets):
    require(action in ('release-test','release-stage') and re.fullmatch('app-v[1-9][0-9]*',version))
    upload=Path.home().resolve()/'voz-professor-migracao'
    owned_parent(upload)
    root=upload/'runtime'
    root.mkdir(mode=0o700,exist_ok=True)
    restricted(root)
    package=Path(sys.argv[0]).resolve(strict=True)
    require(package.parent==upload)
    target=root/version
    require(not target.exists() and not target.is_symlink())
    # A private sibling allows the same path checks as the future application.
    with tempfile.TemporaryDirectory(dir=root) as tmp:
        scratch=Path(tmp)
        temp=root/('app-v9'+str(secrets.randbits(96)))
        temp.mkdir(mode=0o700)
        try:
            build(temp,root,rules,package,cred,assets)
            require(not target.exists() and not target.is_symlink())
            temp.rename(target if action=='release-stage' else scratch/'finished')
        finally:
            if temp.is_dir() and temp.parent==root and not temp.is_symlink():
                temp.rename(scratch/'unfinished')
    print('OK private disabled candidate ready' if action=='release-stage' else 'OK rehearsal removed. No deployment.')
