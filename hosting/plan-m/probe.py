"""Short-lived HTTPS test on the cPanel staging hostname. Synthetic data only."""
from contextlib import closing
from http.client import HTTPSConnection
from pathlib import Path
from tempfile import TemporaryDirectory
from runtime import connect
import hashlib
import json
import os
import re
import secrets
import sys
import time


def probe(bundle,host):
    if not re.fullmatch(r'[a-z0-9-]+\.[a-z0-9]+\.meusitehostgator\.com\.br',host):
        raise ValueError('Use the temporary hostname')
    home=Path.home().resolve()
    cgi=home/'public_html'/'cgi-bin'
    package=Path(sys.argv[0]).resolve()
    if cgi.resolve(strict=True)!=cgi or package.parent!=home/'voz-professor-migracao':
        raise ValueError('Unexpected path')
    origin='https://'+host
    auth=secrets.token_hex(32)
    with TemporaryDirectory(dir=package.parent) as tmp:
        root=Path(tmp)
        (root/'settings.json').write_text(json.dumps(dict(origin=origin,contact='probe@example.invalid',admin=False)))
        (root/'mfa.key').write_bytes(os.urandom(32))
        from onboarding import prepare,secret_value
        from accounts import otp
        key=(root/'mfa.key').read_bytes()
        pending={'uid':'reader'}
        prepare(key,pending)
        file=root/'portal.sqlite'
        file.touch()
        password=secrets.token_hex(20)
        salt=secrets.token_hex(32)
        password_hash=salt+':'+hashlib.scrypt(password.encode(),salt=salt.encode(),n=16384,r=8,p=1,dklen=64).hex()
        with closing(connect(file)) as db:
            db.executescript(bundle['schema'])
            db.execute("INSERT INTO metadata VALUES('site-settings-v2',?)",(json.dumps(dict(features=dict(members=True))),))
            db.execute("""INSERT INTO members(id,username,password,created_at,recovery_hash,mfa_secret)
             VALUES('reader','reader',?,0,'',?)""",(password_hash,pending['box']))
        wrapper=cgi/('voz-'+secrets.token_hex(12)+'.cgi')
        script=f"""#!{sys.executable} -I
import sys,os,json,time,zipfile,hashlib,hmac
from pathlib import Path
os.umask(0o077)
if time.time()>{int(time.time())+180} or not hmac.compare_digest(hashlib.sha256(os.environ.get('HTTP_X_VOZ_PROBE','').encode()).hexdigest(),{hashlib.sha256(auth.encode()).hexdigest()!r}):
    print("Status: 404 Not Found\\r\\nContent-Type: text/plain\\r\\n\\r\\n")
    sys.exit()
sys.path.insert(0,{str(package)!r})
from web import main
with zipfile.ZipFile(sys.path[0]) as z:
    rules=json.loads(z.read('contracts.json'))['rules']
os.environ['REQUEST_URI']='/api/'+os.environ.get('QUERY_STRING','')
os.environ['QUERY_STRING']=''
main(rules, Path({str(root)!r}))
"""
        headers={'X-Voz-Probe':auth,'Content-Type':'application/json','Origin':origin}
        def run(route,body=None,expected=200):
            conn=HTTPSConnection(host,timeout=9)
            try:
                conn.request('GET' if body is None else 'POST','/cgi-bin/'+wrapper.name+'?'+route,
                             None if body is None else json.dumps(body),headers)
                response=conn.getresponse()
                print(route,response.status,flush=True)
                if response.status!=expected or response.getheader('Content-Type','').split(';')[0]!='application/json':
                    raise ValueError('HTTP')
                for name,cookie in response.getheaders():
                    if name.lower()=='set-cookie' and cookie.startswith('voz_member='):
                        if not all(attr in cookie.lower() for attr in ('secure','httponly','samesite=strict','path=/api')):
                            raise ValueError('Cookie')
                        headers['Cookie']=cookie.split(';')[0]
                return json.loads(response.read(10000))
            finally:
                conn.close()
        with wrapper.open('x') as out:
            out.write(script)
        try:
            wrapper.chmod(0o755)
            if not run('health')['ok'] or run('catalog/content')['total']!=0:
                raise ValueError('Health')
            data=run('member/login',dict(username='reader',password=password,code=otp(secret_value(key,pending),int(time.time())//30)))
            if run('member/space')['revision']!=0:
                raise ValueError('Login')
            run('member/activity',{},403)
            headers['X-CSRF-Token']=data['csrf']
            run('member/activity',{})
            run('member/logout',{})
            run('member/space',expected=401)
            print('OK HTTPS + CGI + isolated SQLite')
        finally:
            wrapper.unlink()
            print('CGI removed',flush=True)
