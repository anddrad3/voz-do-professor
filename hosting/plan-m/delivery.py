"""Pages served from a private bundle and media restricted by publication status."""
import json
import hashlib
import re
from html import escape
from http.cookies import SimpleCookie
from urllib.parse import parse_qs, urlsplit
from accounts import session
from catalog import catalog, get_record
from classroom import guard
from runtime import Failure, features, limit

CSP=("default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self'; "
     "img-src 'self' data: https://tile.openstreetmap.org https://www.google.com https://www.gstatic.com; "
     "connect-src 'self'; object-src 'none'; frame-src 'self'; base-uri 'self'; form-action 'self'; frame-ancestors ")
PDF={'/formularios/voz-do-professor.pdf':'voice','/guias/guia-voz-do-professor.pdf':'guide'}


def article(row,detail):
    def text(key):
        return escape(str(row.get(key) or ''))
    title=text('title')
    if not detail and re.fullmatch('[0-9a-zA-Z_-]{1,100}',row['id']):
        title=f'<a href="/leitura/{row["id"]}">{title}</a>'
    heading='h1' if detail else 'h2'
    content=text('body') if detail else text('summary')
    image=''
    if re.fullmatch(r'[0-9a-f]{40}\.jpg',text('image')) and text('imageCredit'):
        image=(f'<figure class="record-image"><img src="/media/{text("image")}" alt="" width="800" height="500" loading="lazy">'
               f'<figcaption>{text("imageCredit")}</figcaption></figure>')
    place=' · '.join(p for p in [text('city'),text('state'),'Brasil' if text('country')=='BR' else text('country')] if p)
    source=''
    try:
        url=urlsplit(row.get('sourceUrl') or '')
        if url.scheme=='https' and url.hostname and not url.username and not url.password:
            source=f'<a class="button" href="{text("sourceUrl")}" rel="noopener noreferrer" target="_blank">Conferir fonte original</a>'
    except ValueError:
        pass
    return (f'<article class="card"><p class="meta">{text("type")} · {text("sourceName")}</p>'
            f'<{heading}>{title}</{heading}>{image}<p class="body">{content or text("body") or text("summary")}</p>'
            f'<p>{place}</p>{source}</article>')


def reading(db,template,rules,flags,cfg,env,uid):
    from gemini import switches
    data={'config':dict(features=flags,contactEmail=cfg['contact'],demo=False,ai=switches(cfg.get('ai',{})))}
    nav='<nav><a class="button small" href="/">Direitos e Notícias</a>'
    if flags['voice']:
        nav+=' <a class="button small" href="/formularios/voz-do-professor.pdf">Formulário de relato</a>'
    nav+='</nav>'
    footer=''
    if uid:
        row=get_record(db,uid,flags,rules['news'])
        guard(row['kind'] in ('content','story'),404)
        base='https://vozdoprofessor.com.br/'
        file=row.get('image') or ''
        picture='media/'+file if re.fullmatch(r'[a-f0-9]{40}\.jpg',file) and row.get('imageCredit') else 'logo.png'
        desc=' '.join((row.get('summary') or row.get('excerpt') or row.get('body') or row['title']).split())[:220]
        props={'type':'article','title':row['title'],'description':desc,'image':base+picture,'url':base+'leitura/'+uid,'site_name':'Voz do Professor'}
        meta=''.join(f'<meta property="og:{key}" content="{escape(value)}">' for key,value in props.items())
        template=template.replace('</head>',meta+'</head>',1)
        cards=article(row,True)
    else:
        page=parse_qs(env.get('QUERY_STRING',''),max_num_fields=100).get('page',['1'])[0]
        if not re.fullmatch('[1-9][0-9]{0,4}|100000',page):
            page='1'
        result=data['catalog']=catalog(db,dict(page=page),flags,rules['news'])
        n,pages=result['page'],max(1,result['pages'])
        nav+='<h1>Direitos e Notícias</h1><p>Voz do Professor · Informação, autonomia e valorização docente.</p>'
        cards=''.join(article(row,False) for row in result['items']) or '<p>Nenhuma publicação disponível.</p>'
        if not flags['content']:
            cards='<p>Esta ferramenta está desativada.</p>'
        footer='<nav class="form-actions" aria-label="Páginas do catálogo">'
        if n>1:
            footer+=f'<a class="button" href="/leitura?page={n-1}">Anterior</a>'
        footer+=f'<span>Página {n} de {pages}</span>'
        if n<pages:
            footer+=f'<a class="button" href="/leitura?page={n+1}">Próxima</a>'
        footer+='</nav>'
    attr=f' data-initial-record="{uid}"' if uid else ''
    layout='publication-thread' if uid else 'grid'
    main=(f'<main id="main" tabindex="-1"{attr}><section class="reading-server">{nav}'
          '<noscript><p>Modo de leitura sem JavaScript. Filtros e consultas exigem JavaScript.</p></noscript>'
          f'<div class="{layout}">{cards}</div>{footer}</section></main>')
    output,num=re.subn(r'<main id="main"[^>]*>.*?</main>',lambda _:main,template,flags=re.S)
    guard(num==1,503)
    bootstrap=json.dumps(data,separators=(',',':')).replace('<',r'\u003c')
    return output.replace('</body>','<script type="application/json" id="public-bootstrap">'+bootstrap+'</script></body>').encode()


def preview(db,folder,path):
    published=re.fullmatch(r'/api/admin/instagram/media/(avatar|[0-9]{1,30})/image',path)
    queued=re.fullmatch(r'/api/admin/instagram/([a-zA-Z0-9_-]{1,160})/image',path)
    directory=folder/'instagram'
    guard(not directory.is_symlink(),404)
    def load(file):
        if file.is_file() and not file.is_symlink() and 0<file.stat().st_size<=8388608:
            data=file.read_bytes()
            if data.startswith(b'\xff\xd8') and data.endswith(b'\xff\xd9'):
                return data
    if published:
        ref=published[1]
        row=db.execute("SELECT value FROM metadata WHERE key='instagram-profile'").fetchone()
        guard(row,404)
        profile=json.loads(row[0])
        if ref=='avatar':
            url=(profile.get('profile') or {}).get('profile_picture_url')
        else:
            post=next((p for p in profile.get('posts',[]) if p.get('id')==ref),None)
            guard(post,404)
            url=post.get('thumbnail_url' if post.get('media_type')=='VIDEO' else 'media_url')
        cache=directory/'profile-cache'
        if url and not cache.is_symlink():
            cached=load(cache/(hashlib.sha256(url.encode()).hexdigest()+'.jpg'))
            if cached:
                return cached
        guard(ref!='avatar',404)
        # Official CDN URLs expire. Only fall back on the exact published media ID.
        rows=db.execute("SELECT asset FROM instagram_queue WHERE media_id=? AND status='published' LIMIT 2",
                        (ref,)).fetchall()
    elif queued:
        rows=db.execute('SELECT asset FROM instagram_queue WHERE id=?',(queued[1],)).fetchall()
    else:
        raise Failure(404,'Imagem indisponível.')
    guard(len(rows)==1 and re.fullmatch(r'[a-f0-9]{64}\.(jpg|mp4)',rows[0][0] or ''),404)
    image=load(directory/(rows[0][0][:-4]+'.jpg'))
    guard(image,404)
    return image


def serve(db,rules,cfg,env,folder):
    guard(env['REQUEST_METHOD'] in ('GET','HEAD'),405)
    guard(env.get('HTTPS','').lower() in ('on','1') and 'https://'+env.get('HTTP_HOST','')==cfg['origin'],403)
    path=env['REQUEST_URI'].split('?',1)[0]
    cookies=SimpleCookie(env.get('HTTP_COOKIE',''))
    def identity(owner):
        name='voz_session' if owner else 'voz_member'
        return session(db,owner,cookies[name].value if name in cookies else '',rules,cfg['mfaKey'])['user']
    flags=features(db,rules)
    frame=False
    private=folder/'pages'
    content='text/html; charset=utf-8'
    media=re.fullmatch(r'/(media|api/admin/media)/([0-9a-f]{40}\.jpg)',path)
    download=False
    if re.fullmatch(r'/instagram-media/[a-f0-9]{64}\.jpg',path):
        from ig_queue import eligible,settings
        name=path.split('/')[-1]
        guard(cfg.get('publisher') and settings(db)['mode']=='api' and flags['content'],404)
        row=db.execute("""SELECT * FROM instagram_queue WHERE asset=? AND status IN ('publishing','scheduled')
                     AND attempts>0 AND media_id IS NULL""",(name,)).fetchone()
        guard(row and eligible(db,rules,row),404)
        file=folder/'instagram'/name
        guard(not file.parent.is_symlink() and not file.is_symlink() and file.is_file() and file.stat().st_size<=1500000,404)
        body=file.read_bytes()
        guard(body.startswith(b'\xff\xd8') and body.endswith(b'\xff\xd9'),404)
        content='image/jpeg'
    elif path.startswith('/api/admin/instagram/'):
        guard(cfg.get('admin') and identity(True),401)
        limit(db,'preview:'+env['REMOTE_ADDR'],240)
        body=preview(db,folder,path)
        content='image/jpeg'
        download=parse_qs(env.get('QUERY_STRING','')).get('download')==['1']
    elif media:
        kind,filename=media.groups()
        if kind=='media':
            guard(flags['content'],404)
            extra=" AND status='published' AND demo=0"
        else:
            guard(cfg.get('admin') and identity(True),401)
            extra=''
        file=folder/'media'/filename
        guard(db.execute("SELECT 1 FROM records WHERE kind='content' AND json_extract(data,'$.image')=?"+extra,
                         (filename,)).fetchone() and file.is_file() and not file.is_symlink(),404)
        guard(file.stat().st_size<=5000000,413)
        body=file.read_bytes()
        guard(body.startswith(b'\xff\xd8'),404)
        content='image/jpeg'
    elif path in PDF:
        guard(flags[PDF[path]] or (PDF[path]=='voice' and flags['survey']),404)
        body=(private/path[1:]).read_bytes()
        content='application/pdf'
    elif path in ('/painel','/painel/','/api/sala/gestao'):
        guard(cfg.get('admin') and db.execute('SELECT 1 FROM admin_factors LIMIT 1').fetchone(),404)
        frame=path=='/api/sala/gestao'
        if frame:
            user=identity(False)
            guard(flags['members'] and user and db.execute(
                "SELECT 1 FROM metadata WHERE key='owner-classroom-id' AND value=?",(user['id'],)).fetchone(),404)
        body=(private/'admin.html').read_bytes()
    else:
        guard(path=='/' or re.fullmatch(r'/leitura(?:/[a-zA-Z0-9_-]{1,100})?',path),404)
        limit(db,'reading:'+env['REMOTE_ADDR'],120)
        body=reading(db,(private/'index.html').read_text('utf8'),rules,flags,cfg,env,path[9:] or None)
    headers=['Status: 200','Content-Type: '+content,'Content-Length: '+str(len(body)),
             'X-Content-Type-Options: nosniff','Referrer-Policy: no-referrer',
             'Permissions-Policy: camera=(), microphone=(self), geolocation=(self), payment=(), usb=()',
             'Cache-Control: '+('public, max-age=3600' if path.startswith('/media/') else 'no-store'),
             'X-Frame-Options: '+('SAMEORIGIN' if frame else 'DENY'),
             'Content-Security-Policy: '+CSP+("'self'" if frame else "'none'")]
    if download:
        headers.append('Content-Disposition: attachment; filename="voz-do-professor.jpg"')
    return ('\r\n'.join(headers)+'\r\n\r\n').encode()+(body if env['REQUEST_METHOD']=='GET' else b'')
