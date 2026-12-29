"""Single official publisher. Commit intent before every irreversible request."""
import json
import re
from datetime import datetime
from urllib.parse import urlencode
from urllib.request import Request,build_opener
from credentials import require,ORIGIN
from ig_queue import event,settings,eligible,correct_link
from providers import meta_read
from reels import NoRedirect
from runtime import write


def timestamp(text):
    return int(datetime.fromisoformat(text.replace('Z','+00:00')).timestamp()*1000)


def numeric(value):
    require(isinstance(value,str) and re.fullmatch(r'[0-9]{1,40}',value))
    return value


def permalink(value):
    return value if re.fullmatch(r'https://(?:www\.)?instagram\.com/(?:p|reel|tv)/[\w-]+/?',value or '') else None


class Account:
    def __init__(self,ig):
        self.ig=ig

    def ready(self):
        profile=meta_read(self.ig,'?fields=id,username')
        require(profile['username']=='voz.professor' and profile['id']==self.ig['userId'])
        quota=meta_read(self.ig,'/content_publishing_limit?fields=config,quota_usage')['data'][0]
        return 0<=quota['quota_usage']<min(100,quota['config']['quota_total'])

    def post(self,action,fields):
        require(action in ('media','media_publish'))
        host='graph.facebook.com' if self.ig.get('mode')=='unified' else 'graph.instagram.com'
        url='https://'+host+'/v27.0/'+numeric(self.ig['userId'])+'/'+action
        request=Request(url,data=urlencode(fields).encode(),method='POST',
                        headers={'Authorization':'Bearer '+self.ig['token']})
        with build_opener(NoRedirect()).open(request,timeout=40) as response:
            require(response.status==200)
            return numeric(json.loads(response.read(8192))['id'])

    def status(self,container):
        return meta_read(self.ig,'?fields=status_code',media_id=container)['status_code']

    def recent(self):
        return meta_read(self.ig,'/media?fields=id,caption,permalink,timestamp&limit=25')['data']

    def link(self,media):
        return meta_read(self.ig,'?fields=id,permalink',media_id=media).get('permalink')


def change(db,item,clock,state,error=None,**changes):
    require(changes.keys()<={'container_id','next_at','attempts','media_id','permalink','caption','asset','planned_at','payload'})
    from daily import iso
    changes.update(status=state,error=error,updated_at=iso(clock()))
    args=list(changes.values())+[item['id'],item['status'],item['updated_at']]
    result=db.execute('UPDATE instagram_queue SET '+','.join(k+'=?' for k in changes)+
                      ' WHERE id=? AND status=? AND updated_at=?',args)
    require(result.rowcount==1)
    event(db,item['id'],state,error or '')
    item.update(changes)


def allows_send(db,rules,item,clock):
    now=clock()
    cfg=settings(db)
    if (cfg['mode']!='api' or not cfg['startHour']<=now.hour<cfg['endHour'] or not eligible(db,rules,item)
            or item['media_id'] or item['status'] not in ('failed','scheduled') or not item.get('asset')
            or not correct_link(item) or not 15<=cfg['intervalMinutes']<=180):
        return False
    edition=db.execute('SELECT status FROM ai_daily_runs WHERE day=?',(now.date().isoformat(),)).fetchone()
    if not edition or edition[0]=='running':
        return False
    latest=db.execute("""SELECT max(updated_at) FROM instagram_queue
                      WHERE status IN ('published','confirmed-unresolved','uncertain','publishing')""").fetchone()[0]
    if latest and now.timestamp()*1000-timestamp(latest)<cfg['intervalMinutes']*60000:
        return False
    if item['asset'].endswith('.mp4'):
        for (stamp,) in db.execute("""SELECT updated_at FROM instagram_queue WHERE asset LIKE '%.mp4'
                                   AND status IN ('published','confirmed-unresolved','uncertain','publishing')"""):
            if datetime.fromtimestamp(timestamp(stamp)/1000,now.tzinfo).date()>=now.date():
                return False
    return True


def reconcile(db,item,clock,api):
    matches=[p for p in api.recent() if p.get('caption')==item['caption'] and timestamp(p['timestamp'])>=timestamp(item['created_at'])]
    with write(db):
        if len(matches)==1:
            change(db,item,clock,'published',media_id=numeric(matches[0]['id']),permalink=permalink(matches[0].get('permalink')))
        else:
            change(db,item,clock,'confirmed-unresolved','A Meta confirmou a publicação. Confira o identificador sem reenviar.')


def deliver(db,rules,item,clock,api,video):
    def later(minutes):
        return int(clock().timestamp()*1000)+60000*minutes
    def post(action,fields):
        with write(db):
            if not allows_send(db,rules,item,clock):
                return
            change(db,item,clock,'publishing',attempts=item['attempts']+int(action=='media'))
        # Keep the row in 'publishing' until the ID is durable, including on abrupt exit.
        return numeric(api.post(action,fields))
    try:
        container=item.get('container_id')
        if item['status']=='uncertain':
            if container and api.status(numeric(container))=='PUBLISHED':
                reconcile(db,item,clock,api)
            elif container:
                with write(db):
                    change(db,item,clock,'uncertain','Aguardando conciliação.',next_at=later(60))
            return
        if not correct_link(item):
            # Never mutate a caption already attached to a Meta container.
            if container and api.status(numeric(container))=='PUBLISHED':
                reconcile(db,item,clock,api)
            else:
                with write(db):
                    change(db,item,clock,'review','Confira o link da matéria antes da publicação.')
            return
        if not allows_send(db,rules,item,clock):
            return
        if not api.ready():
            with write(db):
                change(db,item,clock,'scheduled','Aguardando cota da Meta.',next_at=later(60))
            return
        if not container:
            record=json.loads(item['payload'])
            require(re.fullmatch(r'[0-9a-f]{64}\.(?:jpg|mp4)',item['asset']))
            fields=dict(caption=item['caption'])
            if item['asset'].endswith('.mp4'):
                url=video(record)
                require(re.fullmatch(r'https://voz-professor-reels\.onrender\.com/media/[a-f0-9]{64}\.mp4',url))
                fields.update(media_type='REELS',share_to_feed='true',video_url=url)
            else:
                fields.update(image_url=ORIGIN+'/instagram-media/'+item['asset'],alt_text=record['title'])
            container=post('media',fields)
            if not container:
                return
            with write(db):
                change(db,item,clock,'scheduled',container_id=container,next_at=later(1))
        state=api.status(numeric(container))
        if state=='PUBLISHED':
            reconcile(db,item,clock,api)
        elif state=='FINISHED':
            media=post('media_publish',dict(creation_id=container))
            if not media:
                return
            with write(db):
                change(db,item,clock,'published',media_id=media)
            try:
                href=permalink(api.link(media))
                if href:
                    db.execute("UPDATE instagram_queue SET permalink=? WHERE id=? AND media_id=?",(href,item['id'],media))
            except Exception:
                pass
        else:
            with write(db):
                if state in ('ERROR','EXPIRED'):
                    change(db,item,clock,'review','A Meta recusou ou expirou o contêiner. Confira manualmente.')
                else:
                    change(db,item,clock,'scheduled','Aguardando processamento da mídia.',next_at=later(1))
    except Exception:
        with write(db):
            if item['status'] in ('uncertain','publishing'):
                change(db,item,clock,'uncertain','Confirmação pendente. Não reenviar.',next_at=later(60))
            elif item['status']!='published':
                change(db,item,clock,'failed','Falha na preparação ou leitura. Nenhuma confirmação nova.',
                       attempts=item['attempts']+1,next_at=later(2**min(item['attempts'],7)))
