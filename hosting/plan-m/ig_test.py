"""Synthetic publisher, no actual posts, credentials or network."""
from contextlib import closing
from datetime import datetime,timedelta
import json
import sqlite3
from zoneinfo import ZoneInfo
from credentials import require
from ig_queue import control,enqueue,caption,correct_link
from ig_send import deliver
from runtime import Failure,write
from social_sync import scratch


class Mock:
    def __init__(self,fail):
        self.calls=[]
        self.captions=[]
        self.fail=fail

    def post(self,action,fields):
        self.calls.append(action)
        if action=='media':
            self.captions.append(fields['caption'])
        if self.fail==action:
            raise TimeoutError()
        return '123' if action=='media' else '456'

    def ready(self):
        return True

    def status(self,container):
        return 'FINISHED'

    def link(self,media):
        return 'https://www.instagram.com/p/demo/'


def check(bundle):
    rules=bundle['rules']
    for fail in ('media','media_publish',None):
        with closing(scratch(bundle)) as db:
            db.row_factory=sqlite3.Row
            data=dict(type='Notícia',title='Notícia de educação',automatic=True,body='Texto de teste.',
                      sourceName='Senado',image='a'*40+'.jpg',imageCredit='Crédito de teste')
            def insert(ref,path):
                row=dict(data,sourceUrl='https://www12.senado.leg.br/'+path)
                db.execute("INSERT INTO records(id,kind,data,status,updated_at) VALUES(?,'content',?,'published','2026-12-25')",
                           (ref,json.dumps(row)))
            def manage(path,body):
                return control(db,'POST','instagram/'+path,body,dict(publisher=True),rules)
            activate=dict(mode='api',confirmation='SOMENTE NOVAS PUBLICACOES')
            with write(db):
                insert('old','old?utm_source=test')
                manage('activate',activate)
                insert('duplicate','old')
                insert('new','new')
                insert('copy','new#copy')
                require(enqueue(db,rules)==1 and enqueue(db,rules)==0)
                manage('pause',{})
                manage('activate',activate)
                require(enqueue(db,rules)==0)
            db.execute("INSERT INTO ai_daily_runs VALUES('2026-12-28','2026-12-28',NULL,'completed','{}')")
            now=datetime(2026,12,28,12,tzinfo=ZoneInfo('America/Sao_Paulo'))
            api=Mock(fail)
            def load():
                return dict(db.execute('SELECT * FROM instagram_queue').fetchone())
            text=caption(json.loads(load()['payload']))
            require('vozdoprofessor.com.br/' in text and '#/detalhe/new' in text)
            require(not correct_link(dict(record_id='new',caption=text.replace('/new','/another'))))
            require(not correct_link(dict(record_id='new',caption=text+' https://amerindia.alwaysdata.net/')))
            db.execute("UPDATE instagram_queue SET status='scheduled',asset=?,caption=?",('b'*64+'.jpg',text))
            if not fail:
                db.execute("UPDATE instagram_queue SET container_id='123',caption='legacy'")
                deliver(db,rules,load(),lambda:now,api,None)
                require(not api.calls and load()['status']=='review')
                db.execute("UPDATE instagram_queue SET status='scheduled',container_id=NULL,caption=?",(text,))
            deliver(db,rules,load(),lambda:now-timedelta(hours=3),api,None)
            require(not api.calls)
            deliver(db,rules,load(),lambda:now,api,None)
            expected=['media'] if fail=='media' else ['media','media_publish']
            require(api.calls==expected and load()['status']==('uncertain' if fail else 'published'))
            deliver(db,rules,load(),lambda:now+timedelta(hours=2),api,None)
            require(api.calls==expected)
            try:
                manage(load()['id']+'/retry',dict(confirmation='REVISADO'))
            except Failure as error:
                require(error.status==409)
            else:
                raise ValueError('unsafe retry')
    print('OK Instagram history, pause, window, duplicate sources, ambiguous POSTs and retry refusal')
    art_test(bundle)


def cache_test(folder,photo):
    from unittest.mock import patch
    from urllib.parse import parse_qs,urlsplit
    import ig_art
    root=folder/'instagram'/'sources'
    root.mkdir(parents=True)
    path=root/'library-shelves.json'
    pic=dict(author='Teste',license='CC0 1.0',licenseUrl='https://creativecommons.org/publicdomain/zero/1.0/',
             sourceUrl='https://commons.wikimedia.org/wiki/File:Library_shelves.jpg')
    path.write_text(json.dumps(dict(candidates=[pic],expires=1)))
    def fetch(url,bound,jpeg=False):
        if jpeg:
            require(url=='https://upload.wikimedia.org/thumb/test.jpg')
            return photo
        if 'generator=search' in url:
            raise ValueError()
        query=parse_qs(urlsplit(url).query)
        require(query['titles']==['File:Library_shelves.jpg'] and query['iiurlwidth']==['960'])
        info=dict(width=2000,height=1800,mime='image/jpeg',descriptionurl=pic['sourceUrl'],
                  thumburl='https://upload.wikimedia.org/thumb/test.jpg',
                  extmetadata=dict(Artist=dict(value='Teste'),LicenseShortName=dict(value='CC0'),
                  LicenseUrl=dict(value=pic['licenseUrl'])))
        return json.dumps(dict(query=dict(pages={'1':dict(title='File:Library shelves.jpg',imageinfo=[info])})))
    with patch('ig_art.get',side_effect=ValueError()):
        require(not list(ig_art.photos(folder,dict(title='Enem'),set(),1000)))
        require(json.loads(path.read_text())['candidates']==[pic])
    with patch('ig_art.get',side_effect=fetch):
        used=set()
        found=list(ig_art.photos(folder,dict(title='Enem'),used,1000000))
        require(len(found)==1 and found[0]['sourceUrl']==pic['sourceUrl'])
        require(not list(ig_art.photos(folder,dict(title='Enem'),used,1000001)))
    print('OK Commons unavailable, title lookup beyond third theme, thumbnail and duplicate guard')


def art_test(bundle,real=False,renderer=None):
    from ig_worker import cycle
    from ig_art import cover
    from delivery import serve
    import base64
    import hashlib
    from pathlib import Path
    import tempfile
    rules=bundle['rules']
    now=datetime(2026,12,28,12,tzinfo=ZoneInfo('America/Sao_Paulo'))
    with closing(scratch(bundle)) as db,tempfile.TemporaryDirectory(dir=renderer) as tmp:
        folder=Path(tmp)/'synthetic'
        folder.mkdir(mode=0o700)
        sources=folder/'instagram'/'sources'
        sources.mkdir(parents=True)
        (folder/'media').mkdir()
        images=[]
        for i,raw in enumerate(bundle['fixtures']):
            photo=base64.b64decode(raw)
            name=hashlib.sha256(photo).hexdigest()+'.jpg'
            (sources/name).write_bytes(photo)
            images.append(dict(file=name,author='Teste',license='CC0 1.0',
                        licenseUrl='https://creativecommons.org/publicdomain/zero/1.0/',
                        sourceUrl='https://commons.wikimedia.org/wiki/File:Teste'+str(i)))
        (sources/'books.json').write_text(json.dumps(dict(images=images)))
        db.row_factory=sqlite3.Row
        db.execute("INSERT INTO ai_daily_runs VALUES('2026-12-28','2026-12-28',NULL,'completed','{}')")
        control(db,'POST','instagram/activate',dict(mode='api',confirmation='SOMENTE NOVAS PUBLICACOES'),dict(publisher=True),rules)
        def add(ref,extra):
            data=dict(title='Educação e formação dos professores nas escolas de Franca',type='Notícia',sourceName='Senado Federal',
                      automatic=True,sourceUrl='https://www12.senado.leg.br/'+ref,
                      summary='As escolas oferecem oportunidades de formação para professores de várias áreas.',**extra)
            db.execute("INSERT INTO records(id,kind,data,status,updated_at) VALUES(?,'content',?,'published','2026-12-28')",
                       (ref,json.dumps(data)))
        add('test',{})
        api=Mock(None)
        def mock_draw(folder,data,name):
            (folder/'instagram'/(name[:-4]+'.jpg')).write_bytes(photo)
        def video(folder,record):
            require(len({p['file'] for p in record['reelImages']})==3)
            if renderer:
                from ig_art import render
                from reels import NoRedirect
                from urllib.request import Request,build_opener
                import time
                start=time.monotonic()
                url=render(folder,record)
                with build_opener(NoRedirect()).open(Request(url,headers={'Range':'bytes=0-11'}),timeout=25) as res:
                    require(res.status==206 and res.read(12)[4:8]==b'ftyp')
                print('OK signed queue to Render, 206 MP4 in',round(time.monotonic()-start,1),'s. Meta mocked.',flush=True)
                return url
            return 'https://voz-professor-reels.onrender.com/media/'+'a'*64+'.mp4'
        def run():
            cycle(db,rules,folder,lambda:now,api,network=False,draw=cover if real else mock_draw,video=video)
        run()
        def current(ref):
            return db.execute("SELECT * FROM instagram_queue WHERE record_id=?",(ref,)).fetchone()
        require(current('test')['status']=='published' and current('test')['asset'].endswith('.mp4'))
        add('reserved',{})
        run()
        require(current('reserved')['status']=='review')
        from ig_worker import photo_retry
        from ig_queue import settings,event
        from daily import iso
        db.execute("UPDATE instagram_queue SET created_at=? WHERE record_id='reserved'",(iso(now),))
        require(not photo_retry(db,now,settings(db)))
        require(not photo_retry(db,now+timedelta(hours=25),settings(db)))
        later=now+timedelta(hours=1)
        require(photo_retry(db,later,settings(db))['record_id']=='reserved')
        event(db,current('reserved')['id'],'publishing')
        require(not photo_retry(db,later,settings(db)))
        db.execute("DELETE FROM instagram_events WHERE action='publishing' AND queue_id=?",(current('reserved')['id'],))
        event(db,current('reserved')['id'],'photo-recheck')
        require(not photo_retry(db,later,settings(db)))
        name='c'*40+'.jpg'
        (folder/'media'/name).write_bytes(photo)
        add('photo',dict(image=name,imageCredit='Foto de teste'))
        run()
        require(current('photo')['status']=='scheduled' and current('photo')['asset'].endswith('.jpg'))
        cfg=dict(origin='https://vozdoprofessor.com.br',publisher=True)
        db.execute("UPDATE instagram_queue SET caption=replace(caption,?,?) WHERE record_id='photo'",
                   (cfg['origin']+'/','https://amerindia.alwaysdata.net/voz-do-professor/'))
        env=dict(REQUEST_METHOD='GET',HTTPS='on',HTTP_HOST='vozdoprofessor.com.br',
                 REQUEST_URI='/instagram-media/'+current('photo')['asset'])
        def blocked():
            try:
                serve(db,rules,cfg,env,folder)
            except Failure as e:
                require(e.status==404)
                return
            raise ValueError('public preview')
        blocked()
        previous=api.post
        def inspect(action,fields):
            if action=='media':
                require(cfg['origin']+'/' in fields['caption'] and 'alwaysdata.net' not in fields['caption'])
                require(fields['image_url']==cfg['origin']+env['REQUEST_URI'])
                require(b'Content-Type: image/jpeg' in serve(db,rules,cfg,env,folder))
            return previous(action,fields)
        api.post=inspect
        now+=timedelta(minutes=31)
        run()
        require(current('photo')['status']=='published')
        require(len(api.captions)==2)
        for ref,text in zip(('test','photo'),api.captions):
            require('Leia no portal: https://vozdoprofessor.com.br/?utm_source=instagram&utm_medium=social&utm_campaign=noticias#/detalhe/'+ref in text.splitlines())
            require('alwaysdata.net' not in text and len(text)<=2200)
        blocked()
        db.execute("UPDATE instagram_queue SET status='publishing' WHERE record_id='photo'")
        run()
        require(current('photo')['status']=='uncertain' and len(api.calls)==4)
        more=folder/'cache-test'
        more.mkdir()
        cache_test(more,photo)
    print('OK Reel, photo, credits, spacing, restricted delivery and interrupted publisher. GD:',real)


def photo_test(folder):
    """Read only catalogue metadata. No live SQLite, publisher or production writes."""
    from pathlib import Path
    from tempfile import TemporaryDirectory
    from itertools import islice
    import time
    from ig_art import photos,valid,identities,cover,THEMES
    directory=folder/'instagram'/'sources'
    require(directory.is_dir() and not directory.is_symlink())
    with TemporaryDirectory() as temp:
        work=Path(temp)
        sources=work/'instagram'/'sources'
        sources.mkdir(parents=True)
        used=set()
        for theme in THEMES:
            path=directory/(theme.replace(' ','-')+'.json')
            if path.is_file() and not path.is_symlink():
                cache=json.loads(path.read_text('utf8'))
                for pic in cache.get('images',[]):
                    used.update(identities(pic))
                (sources/path.name).write_text(json.dumps(cache))
        sample=dict(title='Provas e educação',type='Notícia',sourceName='Ensaio local')
        pics=list(islice(photos(work,sample,used,int(time.time()*1000)),3))
        print('New CC0 images:',len(pics),flush=True)
        require(pics and len({pic['file'] for pic in pics})==len(pics))
        for pic in pics:
            require(valid(pic))
            cover(work,dict(sample,illustration=pic),pic['file'])
        print('OK temporary JPEG covers. No queue access.')
