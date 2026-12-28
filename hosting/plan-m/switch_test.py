"""Use a disposable domain directory and synthetic vault. No provider operations."""
from pathlib import Path
from unittest.mock import patch
import fcntl
import os
import sys
import zipfile
from site_probe import stage
from switch import apply,checksum,check_file,lease,settings,MAINTENANCE,MARKERS,run_job
from credentials import require


def exercise(app,folder):
    from datetime import datetime
    from timer import cycle,tick
    www=folder/'test-domain'
    www.mkdir()
    (www/'cgi-bin').mkdir()
    control=www/'.well-known'
    control.mkdir()
    (control/'keep').write_bytes(b'certificate')
    root=app.parent
    static=app/'static'
    static.mkdir()
    package=app/'portal.zip'
    with zipfile.ZipFile(sys.argv[0]) as src,zipfile.ZipFile(package,'x') as dest:
        for key in ('routes.htaccess','transition.htaccess'):
            dest.writestr(key,src.read(key))
        if 'site/logo.png' in src.namelist():
            for key in src.namelist():
                if key.startswith('site/'):
                    dest.writestr(key,src.read(key))
        else:
            dest.writestr('site/logo.png',b'logo')
            dest.writestr('site/assets/app.js',b'script')
    with zipfile.ZipFile(package) as archive:
        stage(archive,app,static,'voz-'+'1'*24+'.cgi')
        previous=archive.read('transition.htaccess')
    (www/'.htaccess').write_bytes(previous)
    def refuse(*args):
        try:
            apply(app,www,*args)
        except ValueError:
            return
        raise AssertionError(args[0])
    settings(app,False)
    tick(root)
    require(b'waiting' in (root/'heartbeat.json').read_bytes())
    with lease(root):
        with (root/'traffic.lock').open('rb') as lock:
            try:
                fcntl.flock(lock,fcntl.LOCK_EX|fcntl.LOCK_NB)
            except BlockingIOError:
                pass
            else:
                raise AssertionError('traffic lock')
    with patch.object(Path,'home',return_value=folder),patch.object(sys,'argv',[str(package)]):
        try:
            run_job('daily-backup',{})
        except ValueError:
            pass
        else:
            raise AssertionError('unbound job')
    (www/'logo.png').write_bytes(b'other')
    refuse('mount')
    check_file(www/'logo.png',b'other')
    (www/'logo.png').unlink()
    apply(app,www,'mount')
    check_file(www/'.htaccess',previous)
    apply(app,www,'unmount')
    apply(app,www,'mount')
    proof=checksum(app/'portal.sqlite').hex()
    refuse('start-after-freeze','wrong')
    (root/'social-active').write_bytes(b'other')
    refuse('start-after-freeze',proof)
    (root/'social-active').unlink()
    apply(app,www,'start-after-freeze',proof)
    check_file(root/'serving',app.name.encode())
    check_file(www/'.htaccess',(static/'.htaccess').read_bytes())
    refuse('unmount')
    for marker in MARKERS:
        (root/marker).write_text(app.name)
    def fake(path,job):
        require(path==package)
        if job=='social-refresh':
            raise ValueError()
        return 'ok'
    require(cycle(root,datetime(2026,12,28,7,45),fake)['jobs']=={
            'social-refresh':'failed','publish-next':'ok'})
    require(cycle(root,datetime(2026,12,28,8,0),fake)['jobs']=={
            'daily-refresh':'ok','publish-next':'ok','social-refresh':'failed','daily-backup':'ok'})
    (app/'portal.sqlite').write_bytes(b'new synthetic data')
    apply(app,www,'pause')
    require(cycle(root,datetime(2026,12,28,8,0),fake)['jobs']=={})
    check_file(www/'.htaccess',MAINTENANCE)
    require(not any((root/n).exists() for n in MARKERS))
    refuse('return-after-reconciliation',proof)
    current=checksum(app/'portal.sqlite').hex()
    apply(app,www,'resume',current)
    apply(app,www,'pause')
    apply(app,www,'return-after-reconciliation',current)
    check_file(www/'.htaccess',previous)
    check_file(control/'keep',b'certificate')
    check_file(app/'portal.sqlite',b'new synthetic data')
    require(not any((www/'cgi-bin').iterdir()) and not (www/'logo.png').exists())
    print('OK temporary mount, CGI, writer lock, pause, resume, retained data and redirect recovery')
