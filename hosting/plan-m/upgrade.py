"""Offline code-only upgrade for an active Plan M generation. No database access."""
import hashlib
import json
import os
from pathlib import Path
import re
import sys
import tempfile
import zipfile

def install(app, www, candidate, digest, expect, apply):
    from credentials import owned_parent, restricted, require
    from switch import layout, lease, atomic, check_file
    from site_probe import stage, PAGES
    root = app.parent
    restricted(root)
    restricted(app)
    owned_parent(www)
    old = app/'portal.zip'
    restricted(old)
    content = candidate.read_bytes()
    require(hashlib.sha256(content).hexdigest()==digest)
    with tempfile.TemporaryDirectory(dir=root) as temp:
        work = Path(temp)
        static = work/'static'
        static.mkdir()
        atomic(work/'portal.zip',content,0o600)
        with zipfile.ZipFile(work/'portal.zip') as new, zipfile.ZipFile(old) as prev:
            require(len(set(new.namelist()))==len(new.namelist()) and new.testzip() is None)
            before=json.loads(prev.read('contracts.json'))
            after=json.loads(new.read('contracts.json'))
            require(before['schema']==after['schema'])
            for key in ('timer.py','switch.py','routes.htaccess','transition.htaccess','site_probe.py'):
                require(prev.read(key)==new.read(key))
            current=before['rules']['versions']['commit']
            release=after['rules']['versions']['commit']
            require(re.fullmatch('[a-f0-9]{12}',release) and current==expect and current!=release)
            require(not after['rules']['versions'].get('dirty'))
            handler=re.search(rb'voz-[a-f0-9]{24}\.cgi',(app/'static/.htaccess').read_bytes())[0].decode()
            stage(new,work,static,handler)
        _,routes,files=layout(work,work/'portal.zip')
        with lease(root,True):
            check_file(root/'serving',app.name.encode())
            _,prior,installed=layout(app,old)
            check_file(www/'.htaccess',prior)
            require(prior==routes)
            for name,(data,_) in installed.items():
                check_file(www/name,data)
            pages={name:(work/'pages'/name).read_bytes() for name in PAGES}
            updates={}
            additions={}
            for name,(data,mode) in files.items():
                if name.startswith('cgi-bin/'):
                    continue
                if name in installed:
                    require(installed[name][0]==data)
                    continue
                require(name.startswith('assets/') and mode==0o644)
                for path,perm in ((app/'static'/name,0o600),(www/name,mode)):
                    owned_parent(path.parent)
                    if path.exists() or path.is_symlink():
                        check_file(path,data)
                    else:
                        additions[path]=(data,perm)
            for name,data in pages.items():
                path=app/'pages'/name
                owned_parent(path.parent)
                if data!=path.read_bytes():
                    updates[path]=data
            updates[old]=content
            if not apply:
                print('Checked',current,release,len(additions),'assets',len(updates)-1,'pages')
                return
            archive=root/('before-'+current+'-to-'+release)
            archive.mkdir(mode=0o700)
            originals={path:path.read_bytes() for path in updates}
            atomic(archive/'portal.zip',originals[old],0o600)
            check_file(archive/'portal.zip',originals[old])
            try:
                for path,(data,mode) in additions.items():
                    atomic(path,data,mode)
                for path,data in updates.items():
                    atomic(path,data,0o600)
                _,_,active=layout(app,old)
                for name,(data,_) in active.items():
                    check_file(www/name,data)
            except BaseException:
                for path,data in originals.items():
                    atomic(path,data,0o600)
                raise
            print('Verified code upgrade',current,release)

if __name__=='__main__':
    os.umask(0o077)
    app=Path.cwd().resolve()
    if (app.parent!=Path.home().resolve()/'voz-professor-migracao'/'runtime'
            or not re.fullmatch('app-v[1-9][0-9]*',app.name) or len(sys.argv)!=5
            or sys.argv[1] not in ('check','install') or not re.fullmatch(r'[a-z0-9-]+\.zip',sys.argv[2])):
        sys.exit('Check arguments')
    sys.path.insert(0,str(app/'portal.zip'))
    install(app,Path.home().resolve()/'vozdoprofessor.com.br',app.parent.parent/sys.argv[2],
            sys.argv[3],sys.argv[4],sys.argv[1]=='install')
