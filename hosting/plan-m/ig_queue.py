"""Publication ledger and owner controls. Never expose publisher credentials to the CGI."""
from datetime import datetime,timezone
import json
import re
from urllib.parse import parse_qsl,quote,urlencode,urlsplit,urlunsplit
import uuid
from classroom import guard
from editorial import unpack
from runtime import features


def iso():
    return datetime.now(timezone.utc).isoformat(timespec='milliseconds').replace('+00:00','Z')


def settings(db):
    entry=db.execute("SELECT value FROM metadata WHERE key='instagram-settings'").fetchone()
    cfg=dict(enabled=False,mode='export',activatedAt=None,boundary=None,intervalMinutes=30,
             startHour=10,endHour=20,username='voz.professor')
    if entry:
        cfg.update(json.loads(entry[0]))
    return cfg


def summary(db,cfg):
    counts=[dict(status=r[0],total=r[1]) for r in db.execute('SELECT status,count(*) FROM instagram_queue GROUP BY status')]
    return dict(settings(db),configured=bool(cfg.get('publisher')),counts=counts,
                historical=db.execute('SELECT count(*) FROM instagram_history').fetchone()[0],
                reels=dict(enabled=bool(cfg.get('publisher')),maxPerDay=1,durationSeconds=24,localRetentionDays=0))


def key(record):
    try:
        url=urlsplit(record.get('sourceUrl',''))
        if url.scheme in ('http','https') and url.hostname and url.username is None:
            query=url.query
            pairs=parse_qsl(query,keep_blank_values=True)
            kept=[(k,v) for k,v in pairs if k!='fbclid' and not k.startswith('utm_')]
            if kept!=pairs:
                query=urlencode(kept).replace('~','%7E').replace('%2A','*')
            host=url.hostname.encode('idna').decode()
            if url.port and url.port!=(443 if url.scheme=='https' else 80):
                host+=':'+str(url.port)
            return urlunsplit((url.scheme,host,quote(url.path or '/',safe="/%:@!$&'()*+,;=-._~"),query,''))
    except (ValueError,UnicodeError):
        pass
    return 'record:'+record['id']


def event(db,ref,action,detail=''):
    db.execute('INSERT INTO instagram_events(queue_id,action,at,detail) VALUES(?,?,?,?)',
               (ref,action,iso(),detail[:240]))


def control(db,method,path,body,cfg,rules):
    # Called inside the authenticated management write transaction.
    state=settings(db)
    if path=='instagram/pause' and method=='POST':
        state['enabled']=False
        event(db,None,'paused')
    elif path=='instagram/settings' and method=='PUT':
        guard(set(body)=={'intervalMinutes','startHour','endHour'} and all(type(v)==int for v in body.values()))
        guard(15<=body['intervalMinutes']<=180 and 10<=body['startHour']<body['endHour']<=23)
        state.update(body)
        event(db,None,'settings')
    elif path=='instagram/activate' and method=='POST':
        guard(set(body)<={'mode','intervalMinutes','confirmation'} and body.get('confirmation')=='SOMENTE NOVAS PUBLICACOES')
        mode=body.get('mode')
        minutes=body.get('intervalMinutes',30)
        guard(mode in ('api','export') and type(minutes)==int and 15<=minutes<=180)
        guard(mode!='api' or cfg.get('publisher'),503)
        if not state['activatedAt']:
            for row in db.execute('SELECT r.* FROM records r JOIN publication_ledger p ON p.record_id=r.id'):
                db.execute('INSERT OR IGNORE INTO instagram_history VALUES(?,?)',(row['id'],key(unpack(row))))
            db.execute('INSERT OR IGNORE INTO instagram_history(record_id) SELECT record_id FROM publication_ledger')
            state.update(activatedAt=iso(),boundary=db.execute('SELECT coalesce(max(seq),0) FROM publication_ledger').fetchone()[0])
        state.update(enabled=True,mode=mode,intervalMinutes=minutes)
        event(db,None,'activated',mode)
    elif path=='instagram/check' and method=='POST':
        return dict(ok=True,identified=enqueue(db,rules))
    elif re.fullmatch(r'instagram/[a-zA-Z0-9_-]{1,100}/retry',path) and method=='POST':
        guard(body==dict(confirmation='REVISADO'))
        ref=path.split('/')[1]
        changed=db.execute("""UPDATE instagram_queue SET status='identified',attempts=0,next_at=0,error=NULL,updated_at=?
            WHERE id=? AND status IN ('review','failed') AND asset IS NULL AND container_id IS NULL
            AND media_id IS NULL AND NOT EXISTS(SELECT 1 FROM instagram_events WHERE queue_id=? AND
            action IN ('publishing','uncertain','published','confirmed-unresolved'))""",(iso(),ref,ref))
        guard(changed.rowcount==1,409)
        event(db,ref,'retry')
        return dict(ok=True)
    else:
        guard(False,404)
    db.execute("INSERT OR REPLACE INTO metadata VALUES('instagram-settings',?)",(json.dumps(state),))
    return state


def enqueue(db,rules):
    cfg=settings(db)
    if (not cfg['enabled'] or type(cfg['boundary'])!=int or cfg['boundary']<0 or not cfg['activatedAt']
            or not features(db,rules)['content']):
        return 0
    rows=db.execute("""SELECT r.*,p.seq FROM records r JOIN publication_ledger p ON p.record_id=r.id
        WHERE r.kind='content' AND r.status='published' AND r.demo=0 AND p.seq>?
        AND json_extract(r.data,'$.type') IN ('Notícia','Legislação')
        AND NOT EXISTS(SELECT 1 FROM instagram_history h WHERE h.record_id=r.id)
        AND NOT EXISTS(SELECT 1 FROM instagram_queue q WHERE q.record_id=r.id) ORDER BY p.seq LIMIT 1000""",
        (cfg['boundary'],)).fetchall()
    count=0
    for row in rows:
        data=unpack(row)
        source=key(data)
        if db.execute("""SELECT 1 FROM instagram_history WHERE source_key=?
                UNION ALL SELECT 1 FROM instagram_queue WHERE source_key=? LIMIT 1""",(source,source)).fetchone():
            db.execute("INSERT OR IGNORE INTO instagram_history VALUES(?,?)",(row['id'],source))
            continue
        ref,stamp=str(uuid.uuid4()),iso()
        db.execute("""INSERT INTO instagram_queue(id,record_id,source_key,publication_seq,payload,status,created_at,updated_at)
                      VALUES(?,?,?,?,?,'identified',?,?)""",
                   (ref,row['id'],source,row['seq'],json.dumps(data,ensure_ascii=False),stamp,stamp))
        event(db,ref,'identified')
        count+=1
    return count


def eligible(db,rules,item):
    cfg=settings(db)
    record=db.execute("""SELECT * FROM records WHERE id=? AND kind='content'
                       AND status='published' AND demo=0""",(item['record_id'],)).fetchone()
    if not record or not cfg['enabled'] or not features(db,rules)['content']:
        return False
    data=unpack(record)
    payload=json.loads(item['payload'])
    url=urlsplit(data.get('sourceUrl',''))
    host=url.hostname or ''
    official=host in ('www.gov.uk','agenciabrasil.ebc.com.br') or host.endswith(
        ('.gov.br','.leg.br','.jus.br','.unesp.br','.usp.br'))
    return bool(url.scheme=='https' and '.' in host and url.username is None and not re.search(r'[\s\\]',url.geturl())
        and not re.match(r'^(?:localhost|127\.|10\.|192\.168\.)',host)
        and (data['reviewedAt'] or (official and data.get('automatic')))
        and data['type'] in ('Notícia','Legislação') and data.get('sourceName') and 3<=len(data['title'])<=240
        and any(data.get(k) for k in ('summary','body','excerpt'))
        and key(data)==item['source_key'] and all(data.get(k)==payload.get(k) for k in
            ('id','revision','title','type','body','summary','excerpt','sourceName','sourceUrl','reviewedAt')))


def portal_link(record_id):
    return 'https://vozdoprofessor.com.br/?utm_source=instagram&utm_medium=social&utm_campaign=noticias#/detalhe/'+quote(record_id,safe='')


def correct_link(item):
    text=item.get('caption') or ''
    return ('Leia no portal: '+portal_link(item['record_id']) in text.splitlines()
            and 'alwaysdata.net' not in text.lower())


def caption(data):
    text=data.get('summary') or data.get('excerpt') or data.get('body')
    title=data['title']+'\n\n'
    source=data['sourceUrl']
    link=portal_link(data['id'])
    tail='\n\nLeia no portal: '+link+'\n\nFonte: '+data['sourceName']+'\n'+source
    if data.get('instagramFormat')=='reel':
        tail+='\nImagens do vídeo (ilustrativas):'
        for pic in data['reelImages']:
            tail+='\n'+(pic.get('imageCredit') or pic['author']+' / Commons · CC0')+': '+pic['sourceUrl']
        tail+='\nTrilha: The Measured Truth · fornecida e autorizada pelo responsável.'
    elif data.get('image'):
        tail+='\nFoto: '+data['imageCredit']+'\nOrigem da foto: '+source
    else:
        image=data['illustration']
        tail+='\nImagem ilustrativa: '+image['author']+' / Wikimedia Commons · CC0\n'+image['sourceUrl']
    tail+='\n\nCompartilhe com quem ensina. Acompanhe @voz.professor. Conheça o portal pelo link na bio.\n\n#VozDoProfessor #Educação #Professores '
    tail+='#DireitosDocentes' if data['type']=='Legislação' else '#NotíciasDaEducação'
    room=2200-len(title+tail)
    guard(room>=80)
    text=re.sub('<[^>]*>','',text).strip()
    if len(text)>room:
        end=re.match(r'.*[.!?](?=\s|$)',text[:room],re.S)
        text=end[0] if end else 'Confira os detalhes na fonte original.'
    return title+text+tail
