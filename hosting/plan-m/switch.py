"""Single-site activation. Never edits DNS, provider settings or the source site."""
from contextlib import contextmanager
from pathlib import Path
import hashlib
import json
import os
import re
import sys
import tempfile
import zipfile
from credentials import ORIGIN,owned_parent,restricted,require,web_config
from site_probe import asset,PAGES
from staging import checksum

MARKERS=('social-active','daily-active','publisher-active')
MAINTENANCE=b"""Options -Indexes
RewriteEngine On
RewriteRule ^\\.well-known/(?:acme-challenge|pki-validation)/[a-zA-Z0-9_.-]+$ - [END]
RewriteRule ^ - [R=503,L]
ErrorDocument 503 "Voz do Professor em manutencao. Tente novamente em instantes."
Header always set Cache-Control "no-store"
Header always set Retry-After "180"
"""


def atomic(path,body,mode):
    require(not path.is_symlink())
    with tempfile.NamedTemporaryFile(dir=path.parent,delete=False) as tmp:
        name=Path(tmp.name)
        try:
            tmp.write(body)
            tmp.flush()
            os.fsync(tmp.fileno())
            os.fchmod(tmp.fileno(),mode)
            os.replace(name,path)
        finally:
            name.unlink(missing_ok=True)


@contextmanager
def lease(root,exclusive=False):
    import fcntl
    restricted(root)
    fd=os.open(root/'traffic.lock',os.O_NOFOLLOW|os.O_RDWR|os.O_CREAT,0o600)
    with os.fdopen(fd,'rb+') as gate:
        restricted(root/'traffic.lock')
        fcntl.flock(gate,fcntl.LOCK_EX if exclusive else fcntl.LOCK_SH)
        yield


def gateway(app):
    return rf"""#!{sys.executable} -I
import os,sys,zipfile,json
from pathlib import Path
os.umask(0o077)
folder=Path({str(app)!r})
sys.path.insert(0,str(folder/'portal.zip'))
def unavailable():
    print("Status: 503 Service Unavailable\r\nContent-Type: text/plain\r\nCache-Control: no-store\r\n\r\nIndisponivel.")
    sys.exit()
if os.environ.get('REQUEST_URI','').lower().startswith('/cgi-bin/'):
    unavailable()
try:
    from switch import lease
    from web import main
    with zipfile.ZipFile(sys.path[0]) as package:
        rules=json.loads(package.read('contracts.json'))['rules']
    with lease(folder.parent):
        if (folder.parent/'serving').read_text('ascii')!=folder.name:
            unavailable()
        from datetime import datetime,timezone
        stamp=datetime.fromtimestamp((folder/'went-live').stat().st_mtime,timezone.utc).isoformat()
        for key in ('versions','adminVersions'):
            release=rules[key]
            release.update(environment='production',status='deployed',deployedAt=stamp,
                           synchronized=bool(release.get('commit') and not release.get('dirty')))
        main(rules,folder)
except Exception:
    unavailable()
""".encode()


def layout(app,package):
    static=app/'static'
    require(not static.is_symlink() and static.is_dir())
    route=static/'.htaccess'
    require(not route.is_symlink())
    rules=route.read_bytes()
    handler=re.search(rb'voz-[a-f0-9]{24}\.cgi',rules)[0].decode()
    files={'cgi-bin/.htaccess':(('Options -Indexes +ExecCGI\n<Files "'+handler+'">\nSetHandler cgi-script\n</Files>\n').encode(),0o644),
           'cgi-bin/'+handler:(gateway(app),0o755)}
    with zipfile.ZipFile(package) as archive:
        require(archive.read('routes.htaccess').replace(b'@HANDLER@',handler.encode())==rules)
        for item in archive.namelist():
            if not item.startswith('site/'):
                continue
            key=item[5:]
            require(key in PAGES or asset(key))
            src=(app/'pages' if key in PAGES else static)/key
            require(src.resolve(strict=True)==src and src.is_file())
            body=archive.read(item)
            require(checksum(src)==hashlib.sha256(body).digest())
            if key not in PAGES:
                files[key]=(body,0o644)
        require('logo.png' in files and any(k.startswith('assets/') for k in files))
        return archive.read('transition.htaccess'),rules,files


def settings(app,enable):
    path=app/'settings.json'
    restricted(path)
    cfg=json.loads(path.read_bytes())
    require(cfg['origin']==ORIGIN and re.fullmatch('cred-v[1-9][0-9]*',cfg['credentials']))
    cfg.update(active=enable,ai=enable,mail=enable,admin=enable)
    atomic(path,json.dumps(cfg).encode(),0o600)


def check_file(path,content):
    require(path.resolve(strict=True)==path and path.is_file() and path.read_bytes()==content)


def install(www,files):
    owned_parent(www/'cgi-bin')
    require(not any((www/'cgi-bin').iterdir()))
    require({i.name for i in www.iterdir()}<={'.htaccess','cgi-bin','.well-known'})
    created=[]
    try:
        for key,(data,mode) in files.items():
            file=www/key
            if not file.parent.exists():
                file.parent.mkdir()
                created.append(file.parent)
                file.parent.chmod(0o755)
            owned_parent(file.parent)
            with file.open('xb') as stream:
                created.append(file)
                stream.write(data)
            file.chmod(mode)
            check_file(file,data)
    except BaseException:
        for file in reversed(created):
            file.rmdir() if file.is_dir() else file.unlink()
        raise


def remove_installed(www,files):
    for key,(body,_) in files.items():
        check_file(www/key,body)
    for key in reversed(files):
        (www/key).unlink()
    for path in ('assets','data'):
        if (www/path).exists() and not any((www/path).iterdir()):
            (www/path).rmdir()


def apply(app,www,operation,proof=''):
    root=app.parent
    for path in (root,app,app/'portal.zip',app/'portal.sqlite',app/'schools.sqlite'):
        restricted(path)
    require(re.fullmatch(r'app-v[1-9][0-9]*',app.name))
    owned_parent(www)
    owned_parent(www/'cgi-bin')
    route=www/'.htaccess'
    serving=root/'serving'
    with lease(root,True):
        previous,rules,files=layout(app,app/'portal.zip')
        require(not serving.is_symlink() and not route.is_symlink())
        if operation=='pause':
            check_file(serving,app.name.encode())
            check_file(route,rules)
            atomic(route,MAINTENANCE,0o644)
            serving.unlink()
            settings(app,False)
            for name in MARKERS:
                marker=root/name
                if marker.exists():
                    restricted(marker)
                    require(marker.read_text('ascii').strip()==app.name)
                    marker.unlink()
            print('Paused. Preserve new data and reconcile before any return to source.')
            return
        require(not serving.exists() and not any((root/n).exists() for n in MARKERS))
        if operation=='mount':
            check_file(route,previous)
            require(json.loads((app/'settings.json').read_bytes())['active'] is False)
            install(www,files)
            print('Mounted. Original redirect unchanged. No writer enabled.')
            return
        for key,(data,_) in files.items():
            check_file(www/key,data)
        if operation=='unmount':
            check_file(route,previous)
            require(not (app/'went-live').exists())
            remove_installed(www,files)
            return
        if operation=='return-after-reconciliation':
            check_file(route,MAINTENANCE)
            require((app/'went-live').is_file() and proof==checksum(app/'portal.sqlite').hex())
            require(not any((app/('portal.sqlite'+suffix)).exists() for suffix in ('-wal','-journal')))
            atomic(route,previous,0o644)
            remove_installed(www,files)
            print('Redirect restored. Inactive destination data retained.')
            return
        require(operation in ('start-after-freeze','resume'))
        initial=operation=='start-after-freeze'
        check_file(route,previous if initial else MAINTENANCE)
        require((app/'went-live').exists()!=initial)
        require(not any((app/('portal.sqlite'+suffix)).exists() for suffix in ('-wal','-journal')))
        require(proof==checksum(app/'portal.sqlite').hex())
        try:
            settings(app,True)
            web_config(app,root)
            atomic(serving,app.name.encode(),0o600)
            if initial:
                (app/'went-live').touch(mode=0o600,exist_ok=False)
            atomic(route,rules,0o644)
        except Exception:
            serving.unlink(missing_ok=True)
            settings(app,False)
            if initial and route.read_bytes()==previous:
                (app/'went-live').unlink(missing_ok=True)
            raise
        print('HTTP active. All scheduled jobs remain off.')


def cli(action,version,*args):
    home=Path.home().resolve()
    base=home/'voz-professor-migracao'
    owned_parent(base)
    require(re.fullmatch(r'app-v[1-9][0-9]*',version))
    app=base/'runtime'/version
    require(Path(sys.argv[0]).resolve(strict=True)==app/'portal.zip')
    apply(app,home/'vozdoprofessor.com.br',action,*args)


def run_job(name,rules):
    from credentials import release_settings
    root=Path.home().resolve()/'voz-professor-migracao'/'runtime'
    bundle=Path(sys.argv[0]).resolve(strict=True)
    app=bundle.parent
    require(app.parent==root and bundle.name=='portal.zip')
    with lease(root):
        check_file(root/'serving',app.name.encode())
        release_settings(app,root)
        if name=='daily-backup':
            from snapshot import daily
            daily(app)
            return
        if name=='daily-refresh':
            from daily import scheduled
        elif name=='social-refresh':
            from social_sync import scheduled
        elif name=='publish-next':
            from ig_worker import scheduled
        else:
            raise ValueError()
        scheduled(app,rules)
