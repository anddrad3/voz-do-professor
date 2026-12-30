"""CLI only. No production binding, external request or live SQLite path."""
import json
import os
from pathlib import Path
import secrets
import shutil
import sqlite3
import sys
import tempfile
import zipfile
import base64
import hashlib
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from accounts import login, logout, otp, session
from runtime import Failure, connect, features, now, write
from catalog import catalog, count
from verify import compare, verify


def reject(status, action):
    try:
        action()
    except Failure as error:
        if error.status == status:
            return
    raise ValueError('unexpected status')


def check_snapshot(db):
    db.row_factory = None
    totals = verify(db)
    db.row_factory = sqlite3.Row
    flags = features(db, rules)
    page = catalog(db, {}, flags, rules['news'])
    if not page['items'] or not totals['records']:
        raise ValueError('missing catalog')
    return page


def smoke():
    with tempfile.TemporaryDirectory() as folder:
        file = Path(folder)/'isolated.sqlite'
        file.touch(mode=0o600)
        db = connect(file)
        # SQLite before 3.42 may reject json_extract expression indexes in untrusted schemas.
        db.executescript(bundle['schema'])
        secret = base64.b32encode(os.urandom(20)).decode()
        password = secrets.token_urlsafe(20)
        salt = secrets.token_hex(32)
        encoded = salt+':'+hashlib.scrypt(password.encode(),salt=salt.encode(),n=16384,r=8,p=1,dklen=64).hex()
        key, iv = os.urandom(32), os.urandom(12)
        sealed = AESGCM(key).encrypt(iv, secret.encode(),b'VDP-member-mfa:reader')
        db.execute("INSERT INTO admin_users VALUES('admin','test',?)",(encoded,))
        db.execute("INSERT INTO admin_factors VALUES('admin',?,-1)",(secret,))
        db.execute("""INSERT INTO members(id,username,password,created_at,recovery_hash,mfa_secret)
                   VALUES('reader','reader',?,0,'',?)""",(encoded,base64.urlsafe_b64encode(iv+sealed).decode().rstrip('=')))
        db.execute("INSERT INTO metadata VALUES('site-settings-v2',?)",(json.dumps(dict(features=dict(members=True))),))
        for owner in (True,False):
            payload = {'password':password, 'code':otp(secret,now()//30000)}
            if not owner:
                payload['username']='reader'
            def attempt(data):
                return login(db,data,owner,'127.0.0.1',key)
            reject(401,lambda:attempt(dict(payload,password='invalid')))
            reject(401,lambda:attempt(dict(payload,code='')))
            raw = attempt(payload)
            state = session(db,owner,raw,rules,key)
            if not state['user'] or not state['csrf']:
                raise ValueError('session')
            reject(401,lambda:attempt(payload))
            table = 'admin_session_activity' if owner else 'member_sessions'
            db.execute('UPDATE '+table+' SET last_activity=0')
            if session(db,owner,raw,rules,key)['user']:
                raise ValueError('expiration')
            logout(db,owner,raw)
        print('OK owner/member, MFA, replay, expiry')
        flags = features(db,rules)
        for i in range(27):
            doc = dict(title='Formação de professores nas escolas',type='Notícia',city='Franca',tags=[])
            db.execute("""INSERT INTO records(id,kind,data,status,updated_at,demo)
              VALUES(?,'content',?,?,?,?)""",(str(i),json.dumps(doc),'draft' if i==26 else 'published','2026-01-01',int(i==25)))
        page = catalog(db,dict(page='2',city='franca',q='formacao'),flags,rules['news'])
        if page['total']!=25 or len(page['items'])!=1:
            raise ValueError('pagination')
        def track(uid):
            return count(db,flags,rules,'views',dict(page='detalhe',recordId=uid,consentVersion=rules['terms']),'local')
        reject(404,lambda:track('26'))
        reject(404,lambda:track('25'))
        if track('1')['views']!=1 or track('1')['views']!=2:
            raise ValueError('counter')
        count(db,flags,rules,'traffic',dict(source='Instagram',consentVersion=rules['terms']),'local')
        if db.execute('SELECT sum(total) FROM traffic_monthly').fetchone()[0]!=1:
            raise ValueError('traffic')
        db.close()
        if os.name=='posix':
            from snapshot_test import check_daily
            check_daily(file)
            from credentials_test import exercise as check_credentials
            check_credentials()
        other = Path(folder)/'second.sqlite'
        shutil.copyfile(file,other)
        compare(file,other)
        altered = connect(other)
        altered.execute('UPDATE page_views SET total=0')
        altered.close()
        try:
            compare(file,other)
        except ValueError:
            print('OK catalog, counters, snapshot equality and detection of divergence')
            return
        raise ValueError('undetected changes')


if __name__=='__main__':
    os.umask(0o077)
    with zipfile.ZipFile(sys.argv[0]) as package:
        bundle = json.loads(package.read('contracts.json'))
    rules = bundle['rules']
    if sys.argv[1:]==['selftest']:
        smoke()
        from social_sync import test
        test(bundle)
        from daily_test import check
        check(bundle)
        from ig_test import check as check_instagram
        check_instagram(bundle)
        from webtest import exercise
        exercise(bundle)
    elif sys.argv[1:]==['art-render-test']:
        from ig_test import art_test
        try:
            directory=Path(sys.argv[0]).resolve().parent
            if directory!=Path.home().resolve()/'voz-professor-migracao':
                raise ValueError()
            art_test(bundle,True,directory)
        except Exception as err:
            sys.exit('Integrated test failed: '+type(err).__name__)
    elif sys.argv[1:]==['photo-test']:
        from ig_test import photo_test
        photo_test(Path.cwd())
    elif sys.argv[1:]==['art-test']:
        from ig_test import art_test
        art_test(bundle,True)
    elif sys.argv[1:]==['timer-setup']:
        from timer import setup
        try:
            setup()
        except Exception as err:
            sys.exit('Scheduler unavailable: '+type(err).__name__)
    elif len(sys.argv) in (4,5) and sys.argv[1]=='switch':
        try:
            from switch import cli
            cli(*sys.argv[2:])
        except Exception as err:
            sys.exit('Site switch refused: '+type(err).__name__)
    elif sys.argv[1:] in (['publish-next'],['daily-refresh'],['social-refresh'],['daily-backup']):
        try:
            from switch import run_job
            run_job(sys.argv[1],rules)
        except Exception as err:
            sys.exit('Scheduled task refused: '+type(err).__name__)
    elif sys.argv[1:]==['feed-check']:
        from feeds import check_sources
        check_sources(rules)
    elif sys.argv[1:]==['social-test']:
        try:
            from social_sync import live_test
            live_test(bundle)
        except Exception as err:
            import traceback
            sys.exit('Social check failed: '+type(err).__name__+' lines '+','.join(str(f.lineno) for f in traceback.extract_tb(err.__traceback__)))
    elif sys.argv[1:]==['render-key'] or (len(sys.argv)==3 and sys.argv[1]=='render-test'):
        from render_probe import run
        try:
            run(Path(sys.argv[0]).resolve().parent, bundle['fixtures'], sys.argv[2:])
        except Exception as error:
            sys.exit('Render check failed: '+type(error).__name__+' '+str(getattr(error,'code','')))
    elif sys.argv[1:]==['transition']:
        try:
            from transition import install
            install()
        except Exception as error:
            sys.exit('Transition refused: '+type(error).__name__)
    elif sys.argv[1:]==['cgi']:
        from web import main
        main(rules,Path(sys.argv[0]).resolve().parent)
    elif len(sys.argv)==3 and sys.argv[1] in ('probe','site-test','site-test-direct'):
        if sys.argv[1] in ('site-test','site-test-direct'):
            from site_probe import probe
        else:
            from probe import probe
        try:
            if sys.argv[1]=='site-test-direct':
                probe(bundle,sys.argv[2],direct=True)
            else:
                probe(bundle,sys.argv[2])
        except Exception as error:
            import traceback
            frames=traceback.extract_tb(error.__traceback__)
            sys.exit('Probe failed: '+type(error).__name__+' lines '+','.join(str(f.lineno) for f in frames))
    elif len(sys.argv)==5 and sys.argv[1] in ('release-test','release-stage'):
        try:
            from staging import run
            run(rules,*sys.argv[1:])
        except Exception as err:
            import traceback
            sys.exit('Release refused: '+type(err).__name__+' lines '+','.join(str(f.lineno) for f in traceback.extract_tb(err.__traceback__)))
    elif len(sys.argv) in (2,4) and sys.argv[1]=='combined-check':
        try:
            from combined import combined
            combined(rules,*sys.argv[2:])
        except Exception as err:
            import traceback
            sys.exit('Combined test refused: '+type(err).__name__+' lines '+','.join(str(f.lineno) for f in traceback.extract_tb(err.__traceback__)))
    elif sys.argv[1:]==['receive-assets']:
        try:
            from assets import receive
            receive(rules)
        except Exception as err:
            import traceback
            sys.exit('Assets refused: '+type(err).__name__+' lines '+','.join(str(f.lineno) for f in traceback.extract_tb(err.__traceback__)))
    elif sys.argv[1:]==['provider-check']:
        try:
            from providers import check
            check()
        except Exception:
            sys.exit('Incomplete provider check')
    elif sys.argv[1:]==['import-config']:
        try:
            from credentials import cli
            cli()
        except Exception as error:
            sys.exit('Private import refused: '+type(error).__name__)
    elif sys.argv[1:]==['recipient']:
        from rehearse import create
        create(Path('isolated-check'))
    elif sys.argv[1:]==['rehearse']:
        from rehearse import rehearse
        try:
            rehearse(Path('isolated-check'),Path('staging.enc'),rules)
        except Exception as error:
            sys.exit('Rehearsal failed: '+type(error).__name__)
    elif sys.argv[1:]==['offline'] and hasattr(sqlite3.Connection,'deserialize'):
        raw = bytearray(sys.stdin.buffer.read(64*1024*1024))
        if raw[:16]!=b'SQLite format 3\0':
            raise ValueError('invalid SQLite')
        raw[18:20] = bytes((1,1))
        db = sqlite3.connect(':memory:')
        db.deserialize(bytes(raw))
        raw[:] = b''
        check_snapshot(db)
        from reports import statistics
        stats=statistics(db,rules,features(db,rules),{})
        if len(stats['timeline'])!=12:
            raise ValueError('Report')
        print('OK offline statistics')
        print('OK offline SQLite, integrity, FK, MFA, catalog')
    else:
        sys.exit('selftest or offline required')
