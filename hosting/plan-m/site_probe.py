"""Scoped, temporary Apache rehearsal with an isolated synthetic database."""
import base64
import hashlib
import json
import os
import re
import secrets
import sys
import tempfile
import time
import zipfile
from contextlib import closing,contextmanager
from http.client import HTTPSConnection
from pathlib import Path

PAGES={'admin.html','index.html','guias/guia-voz-do-professor.pdf','formularios/voz-do-professor.pdf'}
STATIC={'theme-init.js','logo.png','mascote.html','instagram-profile.svg','instagram-profile.jpg',
        'instagram-red.png','data/municipios.json','data/LICENSE-municipios.txt'}


def asset(name):
    return name in STATIC or re.fullmatch(r'assets/[a-zA-Z0-9_-][a-zA-Z0-9_.-]*\.(?:js|mjs|css|woff2?|traineddata\.gz)',name)


def pack_site(dist,out):
    for name in sorted(PAGES|STATIC):
        if not (dist/name).is_file():
            raise ValueError('Missing '+name)
    for file in dist.rglob('*'):
        name=file.relative_to(dist).as_posix()
        if file.is_file() and not file.is_symlink() and (name in PAGES or asset(name)):
            if name.endswith('.html') and '/assets/' not in file.read_text('utf8'):
                raise ValueError('Incorrect build')
            out.write(file,'site/'+name)


def stage(package,private,public,handler):
    if not re.fullmatch(r'voz-[0-9a-f]{24}\.cgi',handler):
        raise ValueError()
    htaccess=package.read('routes.htaccess').decode().replace('@HANDLER@',handler)
    with (public/'.htaccess').open('x') as f:
        f.write(htaccess)
    (public/'.htaccess').chmod(0o644)
    for item in package.namelist():
        if not item.startswith('site/'):
            continue
        name=item[5:]
        if not asset(name) and name not in PAGES:
            raise ValueError()
        dest=(public if asset(name) else private/'pages')/name
        dest.parent.mkdir(parents=True,exist_ok=True)
        with dest.open('xb') as out:
            out.write(package.read(item))
        if asset(name):
            dest.parent.chmod(0o755)
            dest.chmod(0o644)
    public.chmod(0o755)


@contextmanager
def handler_file(wrapper,script,domain):
    # The addon domain does not inherit the primary site's ScriptAlias.
    # Do not install a wrapper unless this is our empty, dedicated directory.
    rule=wrapper.parent/'.htaccess'
    created=False
    try:
        if domain:
            if any(wrapper.parent.iterdir()):
                raise ValueError('Unexpected handler directory')
            with rule.open('x') as out:
                created=True
                out.write('Options -Indexes +ExecCGI\n<Files "'+wrapper.name+'">\nSetHandler cgi-script\n</Files>\n')
            rule.chmod(0o644)
        with wrapper.open('x') as out:
            out.write(script)
        try:
            wrapper.chmod(0o755)
            yield
        finally:
            wrapper.unlink()
            print('Handler removed')
    finally:
        if created:
            rule.unlink()


def probe(bundle,host,*,direct=False):
    from runtime import connect
    from accounts import otp
    from runtime import now
    domain=host=='vozdoprofessor.com.br'
    if direct and not domain:
        raise ValueError('Direct mode requires the canonical host')
    if not domain and not re.fullmatch(r'[a-z0-9-]+\.[a-z0-9]+\.meusitehostgator\.com\.br',host):
        raise ValueError()
    home=Path.home().resolve()
    www=home/(host if domain else 'public_html')
    cgi=www/'cgi-bin'
    package=Path(sys.argv[0]).resolve()
    if cgi.resolve(strict=True)!=cgi or package.parent!=home/'voz-professor-migracao':
        raise ValueError()
    def connection_to_host():
        connection=HTTPSConnection(host,timeout=20)
        if domain:
            # Never re-resolve between checking the IP and sending a request.
            # Preserve the real hostname for HTTP, SNI and certificate validation.
            import socket
            def dial(endpoint,*args,**kwargs):
                if endpoint!=(host,443):
                    raise ValueError('Destination')
                target='192.185.177.96' if direct else socket.gethostbyname(host)
                if target!='192.185.177.96':
                    raise ValueError('DNS pending')
                return socket.create_connection((target,443),*args,**kwargs)
            connection._create_connection=dial
        return connection
    if domain:
        with closing(connection_to_host()) as precheck:
            precheck.connect()
    origin='https://'+host
    auth=secrets.token_hex(32)
    with tempfile.TemporaryDirectory(dir=package.parent) as tmp, tempfile.TemporaryDirectory(dir=www,prefix='voz-') as public:
        root=Path(tmp)
        prefix='/'+Path(public).name
        wrapper=cgi/('voz-'+secrets.token_hex(12)+'.cgi')
        with zipfile.ZipFile(package) as z:
            stage(z,root,Path(public),wrapper.name)
        (root/'settings.json').write_text(json.dumps(dict(origin=origin,contact='probe@example.invalid',admin=True)))
        (root/'mfa.key').write_bytes(os.urandom(32))
        file=root/'portal.sqlite'
        file.touch()
        password=secrets.token_hex(20)
        salt=secrets.token_hex(32)
        factor=base64.b32encode(os.urandom(20)).decode()
        hashed=salt+':'+hashlib.scrypt(password.encode(),salt=salt.encode(),n=16384,r=8,p=1,dklen=64).hex()
        photo='a'*40+'.jpg'
        (root/'media').mkdir()
        (root/'media'/photo).write_bytes(base64.b64decode(bundle['fixtures'][0]))
        (root/'instagram').mkdir()
        cover=base64.b64decode(bundle['fixtures'][1])
        (root/'instagram'/('b'*64+'.jpg')).write_bytes(cover)
        with closing(connect(file)) as db:
            db.executescript(bundle['schema'])
            db.execute("INSERT INTO admin_users VALUES('owner','Gestão',?)",(hashed,))
            db.execute("INSERT INTO admin_factors VALUES('owner',?,-1)",(factor,))
            profile=dict(posts=[dict(id='123',media_type='VIDEO',thumbnail_url='https://example.invalid/expired')])
            db.execute("INSERT INTO metadata VALUES('instagram-profile',?)",(json.dumps(profile),))
            db.execute("""INSERT INTO instagram_queue(id,record_id,source_key,publication_seq,payload,status,asset,
                media_id,created_at,updated_at) VALUES('sample','example','local',1,'{}','published',?,
                '123','2026-12-27','2026-12-27')""",('b'*64+'.mp4',))
            doc=dict(title='Formação de professores nas escolas',type='Notícia',image=photo,imageCredit='Teste',
                     body='</script><b>texto</b>',sourceUrl='https://example.invalid/',tags=[])
            db.execute("""INSERT INTO records(id,kind,data,status,updated_at,demo)
                   VALUES('example','content',?,'published','2026-12-27',0)""",(json.dumps(doc),))
        script=rf"""#!{sys.executable} -I
import sys,os,json,time,zipfile,hashlib,hmac
from pathlib import Path
os.umask(0o077)
url=os.environ.get('REQUEST_URI','')
if not url.startswith({prefix+'/'!r}) or time.time()>{int(time.time())+240} or not hmac.compare_digest(hashlib.sha256(os.environ.get('HTTP_X_VOZ_PROBE','').encode()).hexdigest(),{hashlib.sha256(auth.encode()).hexdigest()!r}):
    print("Status: 404 Not Found\r\nContent-Type: text/plain\r\n\r\n")
    sys.exit()
sys.path.insert(0,{str(package)!r})
from web import main
with zipfile.ZipFile(sys.path[0]) as z:
    rules=json.loads(z.read('contracts.json'))['rules']
os.environ['REQUEST_URI']=url[{len(prefix)}:]
main(rules, Path({str(root)!r}),domain_probe={domain!r})
"""
        headers={'X-Voz-Probe':auth,'Content-Type':'application/json','Origin':origin}
        def request(path,status=200,method='GET',data=None):
            connection=connection_to_host()
            try:
                connection.request(method,prefix+path,json.dumps(data) if data is not None else None,headers)
                res=connection.getresponse()
                print(path[:32],res.status,flush=True)
                if res.status!=status:
                    raise ValueError('HTTP')
                for name,cookie in res.getheaders():
                    if name.lower()=='set-cookie' and cookie.startswith('voz_session='):
                        headers['Cookie']=cookie.split(';')[0]
                body=res.read(2000000)
                if res.getheader('Content-Type','').startswith('application/cgi') or body.startswith(b'#!'):
                    raise ValueError('Unexecuted CGI')
                if path=='/api/health' and res.headers.get_content_type()!='application/json':
                    raise ValueError('Unexpected health response')
                return body
            finally:
                connection.close()
        with handler_file(wrapper,script,domain):
            if json.loads(request('/api/health'))!={'ok':True}:
                raise ValueError('health')
            html=request('/').decode()
            entry=re.search(r'src="(/assets/main-[\w-]+\.js)"',html)
            if not entry or 'public-bootstrap' not in html or not request(entry[1]):
                raise ValueError('assets')
            if b'&lt;/script&gt;' not in request('/leitura/example') or json.loads(request('/api/catalog/content?page=1'))['total']!=1:
                raise ValueError('reading')
            if not request('/media/'+photo).startswith(b'\xff\xd8'):
                raise ValueError('JPEG')
            for name in PAGES:
                if name.endswith('.pdf') and not request('/'+name).startswith(b'%PDF'):
                    raise ValueError('PDF')
            request('/admin.html',404)
            preview='/api/admin/instagram/media/123/image'
            request(preview,401)
            request('/api/sala/gestao',404)
            request('/api/admin/dashboard',401)
            if b'data-admin="true"' not in request('/painel'):
                raise ValueError('panel')
            state=json.loads(request('/api/admin/auth/login',200,'POST',dict(password=password,code=otp(factor,now()//30000))))
            headers['X-CSRF-Token']=state['csrf']
            request('/api/admin/dashboard')
            if request(preview)!=cover or request('/api/admin/instagram/sample/image?download=1')!=cover:
                raise ValueError('cover')
            request('/api/admin/instagram/media/124/image',404)
            payload=dict(name='Gestão',idleMinutes=15,avatar='data:image/jpeg;base64,'+bundle['fixtures'][0])
            profile=json.loads(request('/api/admin/profile',200,'PUT',payload))
            if not profile['avatar'].startswith('data:image/jpeg;base64,') or profile['avatar']==payload['avatar']:
                raise ValueError('GD')
            request('/api/admin/auth/logout',200,'POST',{})
            request(preview,401)
            request('/api/admin/dashboard',401)
            print('OK HTTPS, static files, private pages, media, PDFs, MFA, GD')
