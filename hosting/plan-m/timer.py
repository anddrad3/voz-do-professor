"""Private 15-minute runner. The only pre-cutover effect is a private heartbeat."""
from datetime import datetime
import fcntl
import json
import os
from pathlib import Path
import re
import subprocess
import sys
import tempfile
import zipfile
from zoneinfo import ZoneInfo

JOBS=(('daily-active','daily-refresh'),('publisher-active','publish-next'),
      ('social-active','social-refresh'),(None,'daily-backup'))


def safe(path):
    if (path.resolve(strict=True)!=path or path.stat().st_mode & 0o077
            or path.stat().st_uid!=os.geteuid()):
        raise PermissionError()


def setup():
    root=Path.home().resolve()/'voz-professor-migracao'/'runtime'
    safe(root)
    bundle=Path(sys.argv[0]).resolve(strict=True)
    if bundle.parent!=root.parent or (root/'serving').exists():
        raise ValueError()
    file=root/'timer.py'
    with zipfile.ZipFile(bundle) as archive:
        data=archive.read('timer.py')
    if not file.exists():
        with file.open('xb') as out:
            out.write(data)
    safe(file)
    if file.read_bytes()!=data:
        raise ValueError()
    print('OK private timer installed. No schedules created.')


def run(package,name):
    result=subprocess.run([sys.executable,'-I',str(package),name],cwd=package.parent,
              stdin=subprocess.DEVNULL,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL,
              timeout=360,env={'HOME':str(Path.home()),'PATH':'/usr/local/bin:/usr/bin:/bin','LANG':'C.UTF-8'})
    return 'ok' if not result.returncode else 'failed'


def cycle(root,at,invoke=run):
    serving=root/'serving'
    summary=dict(at=at.isoformat(timespec='seconds'),jobs={},state='waiting')
    if not serving.exists():
        return summary
    safe(serving)
    name=serving.read_text('ascii')
    if not re.fullmatch(r'app-v[1-9][0-9]*',name):
        raise ValueError()
    package=root/name/'portal.zip'
    safe(package.parent)
    safe(package)
    summary.update(state='active',release=name)
    for marker,job in JOBS:
        # The child verifies the active generation again under a shared lease.
        # A pause requests an exclusive lease and does not interrupt an in-flight send.
        if not serving.exists() or serving.read_text('ascii')!=name:
            summary['state']='paused'
            break
        if marker:
            path=root/marker
            if not path.exists():
                continue
            safe(path)
            if path.read_text('ascii').strip()!=name:
                continue
        if job=='daily-refresh' and at.hour<8:
            continue
        if job=='daily-backup' and at.minute>=15:
            continue
        try:
            result=invoke(package,job)
        except Exception:
            result='failed'
        summary['jobs'][job]=result
    return summary


def tick(root):
    safe(root)
    with os.fdopen(os.open(root/'timer.lock',os.O_CREAT|os.O_WRONLY|os.O_NOFOLLOW,0o600),'wb') as lock:
        safe(root/'timer.lock')
        try:
            fcntl.flock(lock,fcntl.LOCK_EX|fcntl.LOCK_NB)
        except BlockingIOError:
            return
        now=datetime.now(ZoneInfo('America/Sao_Paulo'))
        report=cycle(root,now)
        with tempfile.NamedTemporaryFile(dir=root,delete=False) as out:
            out.write(json.dumps(report).encode())
        os.replace(out.name,root/'heartbeat.json')
        if 'failed' in report['jobs'].values():
            raise RuntimeError()


if __name__=='__main__':
    os.umask(0o077)
    try:
        directory=Path.home().resolve()/'voz-professor-migracao'/'runtime'
        if Path(__file__).resolve()!=directory/'timer.py':
            raise ValueError()
        safe(directory/'timer.py')
        tick(directory)
    except Exception:
        sys.exit('Scheduled job unavailable')
