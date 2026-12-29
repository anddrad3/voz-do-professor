"""Only GET operations on Meta. No changes to publication state."""
from contextlib import closing
from datetime import datetime,timezone
import hashlib
import json
import os
from pathlib import Path
from zoneinfo import ZoneInfo
import re
import sqlite3
import tempfile
import time
from urllib.error import HTTPError

from credentials import read_vault,require,restricted,release_settings
from providers import meta_read,profile,preview_bytes
from runtime import today,now,write,features,connect

METRICS=('reach','views','shares','saved','profile_visits','total_interactions')
PHOTO_ERROR='Não foi possível atualizar a foto de perfil.'


def iso():
    return datetime.now(timezone.utc).isoformat(timespec='milliseconds').replace('+00:00','Z')


REEL_METRICS=tuple(k for k in METRICS if k!='profile_visits')


def insights(ig,uid,*,reel=False,read=meta_read):
    def query(fields):
        return read(ig,'/insights?metric='+','.join(fields),media_id=uid)
    if reel:
        return query(REEL_METRICS)
    try:
        return query(METRICS)
    except HTTPError as exc:
        # Older imports can lack a format marker. Only retry a rejected metric set.
        if exc.code!=400:
            raise
        return query(REEL_METRICS)


def clean(response):
    result=dict.fromkeys(METRICS)
    for item in response['data']:
        if item.get('name') not in result:
            continue
        value=(item.get('total_value') or {}).get('value')
        if value is None and item.get('values'):
            value=item['values'][0].get('value')
        if type(value) is int and 0<=value<2**63:
            result[item['name']]=value
    return result


def avatar(directory,url,download=preview_bytes):
    directory.mkdir(mode=0o700,exist_ok=True)
    restricted(directory)
    cache=directory/'profile-cache'
    cache.mkdir(mode=0o700,exist_ok=True)
    restricted(cache)
    target=cache/(hashlib.sha256(url.encode()).hexdigest()+'.jpg')
    if target.is_file():
        restricted(target)
        if 0<target.stat().st_size<=8388608:
            return
    data=download(url)
    with tempfile.TemporaryDirectory(dir=cache) as tmp:
        file=Path(tmp)/'new'
        file.write_bytes(data)
        file.chmod(0o600)
        os.replace(file,target)
    # This cache contains only derived, replaceable previews from the official CDN.
    images=sorted((f for f in cache.iterdir() if re.fullmatch(r'[0-9a-f]{64}\.jpg',f.name)
                   and not f.is_symlink() and f.is_file() and f!=target),key=lambda f:f.stat().st_mtime)
    for old in images[:-79]:
        old.unlink()


def refresh(db,folder,ig,reader=profile,cache=avatar):
    at=now()
    with write(db):
        key='plan-m-profile-at'
        row=db.execute('SELECT value FROM metadata WHERE key=?',(key,)).fetchone()
        pending=db.execute("SELECT 1 FROM metadata WHERE key='plan-m-request-social'").fetchone()
        if row and int(row[0])>at-(600000 if pending else 900000):
            return
        db.execute('INSERT OR REPLACE INTO metadata VALUES(?,?)',(key,str(at)))
    try:
        current=reader(ig)
        require(current['profile']['id']==ig['userId'] and current['profile']['username']=='voz.professor')
        require(len(current['posts'])<=50)
        snapshot=dict(current,updatedAt=iso(),error=None)
        try:
            cache(folder/'instagram',current['profile']['profile_picture_url'])
        except Exception:
            snapshot['error']=PHOTO_ERROR
    except Exception:
        row=db.execute("SELECT value FROM metadata WHERE key='instagram-profile'").fetchone()
        snapshot=json.loads(row[0]) if row else dict(profile=None,posts=[],updatedAt=None)
        snapshot['error']='Falha na consulta do perfil oficial. Última leitura preservada.'
    with write(db):
        if db.execute('SELECT value FROM metadata WHERE key=?',(key,)).fetchone()[0]!=str(at):
            return
        db.execute("INSERT OR REPLACE INTO metadata VALUES('instagram-profile',?)",(json.dumps(snapshot),))
    return snapshot


def collect(db,ig,day,snapshot,reader=insights):
    # Reserve only once, even with overlapping schedulers. Never replace a prior day.
    with write(db):
        if not db.execute("INSERT OR IGNORE INTO instagram_metrics(day,details) VALUES(?,?)",
                          (day,json.dumps(dict(status='collecting')))).rowcount:
            return
    count=((snapshot or {}).get('profile') or {}).get('followers_count')
    if type(count) is not int or not 0<=count<2**63 or (snapshot or {}).get('error') not in (None,PHOTO_ERROR):
        count=None
    details=dict(status='finished',posts=[],error=None if count is not None else 'Seguidores indisponíveis.')
    started=time.monotonic()
    rows=db.execute("""SELECT id,media_id,payload,updated_at,asset FROM instagram_queue
        WHERE status='published' AND media_id IS NOT NULL ORDER BY updated_at DESC LIMIT 20""").fetchall()
    for uid,media,payload,stamp,asset in rows:
        try:
            require(time.monotonic()-started<35)
            data=json.loads(payload)
            reel=data.get('instagramFormat')=='reel' or (asset or '').endswith('.mp4')
            values=clean(reader(ig,media,reel=reel))
            require(any(v is not None for v in values.values()))
            details['posts'].append(dict(id=uid,category=data.get('type'),
                                         publishedAt=stamp,**values))
        except HTTPError as exc:
            details['error']='Parte das métricas ficou indisponível.'
            if exc.code not in (400,404):
                break
        except Exception:
            details['error']='Algumas métricas estão indisponíveis. Confira a permissão de insights.'
            break
    details['collectedAt']=iso()
    with write(db):
        db.execute('UPDATE instagram_metrics SET followers=?,details=? WHERE day=?',
                   (count,json.dumps(details),day))
    return details


def due(db,rules,clock):
    row=db.execute("SELECT value FROM metadata WHERE key='instagram-settings'").fetchone()
    settings=json.loads(row[0]) if row else {}
    if (settings.get('enabled') is not True or settings.get('mode')!='api'
            or not features(db,rules)['content'] or not 19<=clock.hour<settings.get('endHour',20)
            or clock.hour<settings.get('startHour',10)):
        return False
    day=clock.date().isoformat()
    daily=db.execute('SELECT status FROM ai_daily_runs WHERE day=?',(day,)).fetchone()
    return bool(daily and daily[0]!='running' and
                not db.execute('SELECT 1 FROM instagram_metrics WHERE day=?',(day,)).fetchone())


def scheduled(folder,rules):
    root=Path.home().resolve()/'voz-professor-migracao'/'runtime'
    settings,vault=release_settings(folder,root)
    marker=root/'social-active'
    restricted(marker)
    require(settings['admin'] and marker.read_text('ascii').strip()==folder.name)
    ig=read_vault(vault)['instagram']
    with closing(connect(folder/'portal.sqlite')) as db:
        clock=datetime.now(ZoneInfo('America/Sao_Paulo'))
        requested=db.execute("SELECT value FROM metadata WHERE key='plan-m-request-social'").fetchone()
        current=refresh(db,folder,ig)
        if requested and current:
            db.execute("DELETE FROM metadata WHERE key='plan-m-request-social' AND value=?",(requested[0],))
        if current and due(db,rules,clock):
            collect(db,ig,clock.date().isoformat(),current)


def scratch(bundle):
    db=sqlite3.connect(':memory:',isolation_level=None)
    db.executescript(bundle['schema'])
    return db


def fixture(db,media):
    db.execute("""INSERT INTO instagram_queue(id,record_id,source_key,publication_seq,payload,
        status,media_id,created_at,updated_at) VALUES('probe','probe','probe',1,?,'published',?,?,?)""",
        (json.dumps(dict(type='Notícia')),media,iso(),iso()))


def test(bundle):
    with closing(scratch(bundle)) as db:
        clock=datetime.now(ZoneInfo('America/Sao_Paulo')).replace(hour=19)
        day=clock.date().isoformat()
        rules=bundle['rules']
        db.execute("INSERT INTO metadata VALUES('instagram-settings',?)",(json.dumps(dict(enabled=True,mode='api')),))
        require(not due(db,rules,clock))
        db.execute("INSERT INTO ai_daily_runs(day,started_at,status,summary) VALUES(?,?,'running','{}')",(day,iso()))
        require(not due(db,rules,clock))
        db.execute("UPDATE ai_daily_runs SET status='finished'")
        require(due(db,rules,clock) and not due(db,rules,clock.replace(hour=18)) and not due(db,rules,clock.replace(hour=20)))
        fixture(db,'12')
        ig=dict(userId='123')
        def read(ig):
            return dict(profile=dict(id='123',username='voz.professor',followers_count=9,
                                     profile_picture_url='test'),posts=[],hasMore=False)
        current=refresh(db,Path('.'),ig,read,lambda *args: None)
        require(current['error'] is None and refresh(db,Path('.'),ig,read) is None)
        db.execute("DELETE FROM metadata WHERE key='plan-m-profile-at'")
        last=refresh(db,Path('.'),ig,lambda _: {})
        require(last['error'] and last['profile']==current['profile'])
        def response(*args,reel):
            require(not reel)
            return dict(data=[dict(name='views',values=[dict(value=0)]),dict(name='saved',values=[]),
                              dict(name='reach',total_value=dict(value=5)),dict(name='shares',total_value=dict(value=-1))])
        details=collect(db,ig,day,current,response)
        require(not due(db,rules,clock))
        item=details['posts'][0]
        require(item['views']==0 and item['reach']==5 and item['shares'] is None and item['saved'] is None)
        require(collect(db,ig,day,last,response) is None)
        require(db.execute('SELECT followers FROM instagram_metrics').fetchone()[0]==9)
        require(db.execute('SELECT status FROM instagram_queue').fetchone()[0]=='published')
        def probe(query,code):
            calls=[]
            def read(ig,path,media_id):
                calls.append(path)
                if 'profile_visits' in path:
                    raise HTTPError('',code,'',{},None)
                return response(reel=False)
            result=clean(insights(ig,'12',reel=query,read=read))
            require(result['profile_visits'] is None and result['views']==0)
            require(len(calls)==(1 if query else 2))
        probe(True,400)
        probe(False,400)
        try:
            probe(False,429)
        except HTTPError as exc:
            require(exc.code==429)
        else:
            raise ValueError('Unexpected retry')
        db.execute("UPDATE instagram_queue SET asset='test.mp4',updated_at='2999-01-01' WHERE id='probe'")
        db.execute("""INSERT INTO instagram_queue(id,record_id,source_key,publication_seq,payload,
             status,media_id,created_at,updated_at) VALUES('photo','photo','photo',2,'{}','published','13',?,?)""",
             (iso(),iso()))
        def missing(ig,media,reel):
            if media=='12':
                require(reel)
                raise HTTPError('',404,'',{},None)
            return response(reel=reel)
        part=collect(db,ig,'2099-01-02',current,missing)
        require(part['error'] and [p['id'] for p in part['posts']]==['photo'])
        print('OK social profile fallback, daily reservation, unavailable metrics and unchanged queue')


def live_test(bundle):
    folder=Path.cwd()
    require(folder.parent==Path.home().resolve()/'voz-professor-migracao'
            and re.fullmatch('cred-v[1-9][0-9]*',folder.name))
    restricted(folder)
    ig=read_vault(folder/'vault')['instagram']
    with closing(scratch(bundle)) as db,tempfile.TemporaryDirectory(dir=folder) as tmp:
        snap=refresh(db,Path(tmp),ig)
        require(not snap['error'] and snap['posts'])
        print('OK official profile, avatar and feed, private scratch storage')
        fixture(db,snap['posts'][0]['id'])
        detail=collect(db,ig,today(),snap)
        require(collect(db,ig,today(),snap) is None)
        require(not detail['error'] and detail['posts'])
        print('Official fields returned:',','.join(k for k in METRICS if detail['posts'][0][k] is not None) or 'none')
    print('OK duplicate collection blocked. In-memory test only. No publication.')
