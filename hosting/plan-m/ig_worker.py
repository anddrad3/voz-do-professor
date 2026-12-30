"""Run a single queue operation per invocation. The OS releases the lock on interruption."""
from contextlib import closing
from datetime import datetime,timedelta
from pathlib import Path
import json
from zoneinfo import ZoneInfo

from credentials import read_vault,require,restricted,release_settings
from daily import iso
from ig_art import choose,cover,render
from ig_queue import caption,eligible,enqueue,settings,event
from ig_send import Account,change,deliver,timestamp
from runtime import connect,digest,features,write


NO_PHOTO='Sem foto autorizada disponível. Publicação suspensa.'


def photo_retry(db,current,cfg):
    # Reconsider a recent, automatic preflight only once, never a delivery.
    # No manual reviews, pre-activation rows or prior publication attempts.
    if cfg['mode']!='api' or type(cfg.get('boundary'))!=int:
        return
    return db.execute("""SELECT q.* FROM instagram_queue q JOIN records r ON r.id=q.record_id
        WHERE r.status='published' AND r.demo=0 AND q.publication_seq>?
        AND q.status='review' AND q.error=? AND q.attempts=0
        AND q.asset IS NULL AND q.media_id IS NULL AND q.container_id IS NULL AND q.caption IS NULL
        AND json_extract(q.payload,'$.automatic')=1
        AND q.created_at>=? AND q.updated_at<=?
        AND EXISTS(SELECT 1 FROM instagram_events WHERE queue_id=q.id AND action='review' AND detail=?)
        AND NOT EXISTS(SELECT 1 FROM instagram_events WHERE queue_id=q.id
                       AND action NOT IN ('identified','preparing','review'))
        ORDER BY q.publication_seq LIMIT 1""",(cfg['boundary'],NO_PHOTO,
        iso(current-timedelta(hours=24)),iso(current-timedelta(minutes=45)),NO_PHOTO)).fetchone()


def plan(db,clock,cfg):
    current=clock()
    last=db.execute("""SELECT max(CASE WHEN status IN ('published','confirmed-unresolved') THEN updated_at
                    ELSE planned_at END) FROM instagram_queue WHERE status IN
                    ('scheduled','published','confirmed-unresolved','preparing','failed')""").fetchone()[0]
    if last:
        current=max(current,datetime.fromtimestamp(timestamp(last)/1000,current.tzinfo)+timedelta(minutes=cfg['intervalMinutes']))
    if current.hour>=cfg['endHour']:
        current=(current+timedelta(days=1)).replace(hour=0)
    if current.hour<cfg['startHour']:
        current=current.replace(hour=cfg['startHour'],minute=0,second=0,microsecond=0)
    return current


def cycle(db,rules,folder,clock,api,*,network=True,draw=cover,video=render):
    current=clock()
    at=int(current.timestamp()*1000)
    with write(db):
        for row in db.execute("SELECT * FROM instagram_queue WHERE status IN ('publishing','preparing')").fetchall():
            if row['status']=='publishing':
                change(db,dict(row),clock,'uncertain','Interrupção no envio. Aguardando conciliação.')
            else:
                change(db,dict(row),clock,'identified')
        cfg=settings(db)
        if not cfg['enabled'] or not features(db,rules)['content']:
            return
        enqueue(db,rules)
        sending=cfg['mode']=='api' and cfg['startHour']<=current.hour<cfg['endHour']
        daily=db.execute('SELECT status FROM ai_daily_runs WHERE day=?',(current.date().isoformat(),)).fetchone()
        sending=bool(sending and daily and daily[0]!='running')
        row=None
        if sending:
            row=db.execute("""SELECT * FROM instagram_queue WHERE status='uncertain' AND container_id IS NOT NULL
                            AND next_at<=? ORDER BY publication_seq LIMIT 1""",(at,)).fetchone()
        if not row:
            row=db.execute("""SELECT q.* FROM instagram_queue q JOIN records r ON r.id=q.record_id
                WHERE r.status='published' AND r.demo=0 AND q.status IN ('identified','scheduled','failed')
                AND q.next_at<=? AND q.attempts<5 AND q.media_id IS NULL
                AND (q.asset IS NULL OR (?=1 AND (q.planned_at IS NULL OR q.planned_at<=?)))
                ORDER BY q.container_id IS NULL,q.publication_seq LIMIT 1""",(at,int(sending),iso(current))).fetchone()
        if not row and network:
            row=photo_retry(db,current,cfg)
            if row:
                event(db,row['id'],'photo-recheck')
        if not row:
            return
        item=dict(row)
        uncertain=item['status']=='uncertain'
        if not uncertain:
            if not eligible(db,rules,item):
                change(db,item,clock,'review','Confira a fonte, o resumo e a versão publicada.')
                return
            legacy='https://amerindia.alwaysdata.net/voz-do-professor/'
            if (item['asset'] and not item['attempts'] and not item['container_id']
                    and legacy in (item['caption'] or '')):
                change(db,item,clock,item['status'],caption=item['caption'].replace(
                    legacy,'https://vozdoprofessor.com.br/'))
            if not item['asset']:
                if item['container_id'] or db.execute("SELECT count(*) FROM instagram_queue WHERE asset IS NOT NULL").fetchone()[0]>=500:
                    change(db,item,clock,'review','Verifique o histórico e a capacidade do acervo.')
                    return
                target=plan(db,clock,cfg)
                change(db,item,clock,'preparing')
    if not uncertain and not item['asset']:
        try:
            data=choose(db,item,folder,target.date().isoformat(),at,network)
            if not data:
                with write(db):
                    change(db,item,clock,'review',NO_PHOTO)
                return
            payload=json.dumps(data,ensure_ascii=False,separators=(',',':'))
            name=digest(item['id']+payload)+('.mp4' if data.get('instagramFormat')=='reel' else '.jpg')
            text=caption(data)
            draw(folder,data,name)
            with write(db):
                require(eligible(db,rules,item))
                require(settings(db)['mode']==cfg['mode'])
                change(db,item,clock,'scheduled' if cfg['mode']=='api' else 'export-ready',
                       caption=text,payload=payload,asset=name,planned_at=iso(target))
        except Exception:
            with write(db):
                change(db,item,clock,'failed','Não foi possível preparar a arte.',attempts=item['attempts']+1,
                       next_at=at+900000)
            return
    if sending and (uncertain or not item['planned_at'] or timestamp(item['planned_at'])<=at):
        deliver(db,rules,item,clock,api,lambda record:video(folder,record))


def scheduled(folder,rules):
    import fcntl
    root=Path.home().resolve()/'voz-professor-migracao'/'runtime'
    settings_file,vault=release_settings(folder,root)
    marker=root/'publisher-active'
    restricted(marker)
    require(settings_file['admin'] and marker.read_text('ascii').strip()==folder.name)
    with marker.open('rb') as lock:
        try:
            fcntl.flock(lock,fcntl.LOCK_EX|fcntl.LOCK_NB)
        except BlockingIOError:
            return
        import os
        require(os.path.samestat(marker.stat(),os.fstat(lock.fileno())))
        account=Account(read_vault(vault)['instagram'])
        with closing(connect(folder/'portal.sqlite')) as db:
            cycle(db,rules,folder,lambda:datetime.now(ZoneInfo('America/Sao_Paulo')),account)
