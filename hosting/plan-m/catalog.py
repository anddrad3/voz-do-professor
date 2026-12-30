"""Shared editorial rules, public filters and counters; same SQLite schema."""
import json
import re
import unicodedata
from runtime import Failure, limit, today, write


def normalize(value):
    return re.sub('[\u0300-\u036f]', '', unicodedata.normalize('NFD',value or '')).lower().strip()


def plain(value):
    return re.sub('[^a-z0-9]+',' ',normalize(value)).strip()


def evidence(value):
    return (' '+plain(value)+' ').replace(' exame nacional do ensino medio ',' enem ').replace(
        ' ministerio da educacao ',' mec ')


def decision(data, news):
    if data.get('type')!='Notícia':
        return True,data.get('tags',[])
    parts = [data.get('title'), data.get('excerpt')]
    if not data.get('aiGenerated') and not data.get('automatic'):
        parts.append(data.get('body'))
    text = '|'.join(evidence(i) for i in parts if i)

    def matches(rule):
        return all(any(' '+plain(term)+' ' in text for term in group) for group in rule['groups'])

    score = next((x['score'] for x in sorted(news['topics'],key=lambda x:-x['score']) if matches(x)),0)
    related = score>0
    for cap in news['limits']:
        if cap['score']<=score<cap.get('preserveAt',news['directTopicScore']) and matches(cap):
            score, related = cap['score'], cap['educational']
            break
    tags = (['Educação'] if related else [])+[t for t in data.get('tags',[]) if plain(t)!='educacao']
    return score>=news['minimumScore'], tags


def views(db,uid):
    return db.execute('SELECT coalesce(sum(total),0) FROM page_views WHERE record_id=?',(uid,)).fetchone()[0]


def item(row,flags,news,listing=False):
    if not row or row['demo'] or row['status']!='published':
        return None
    data = json.loads(row['data'])
    kind, category = row['kind'], data.get('type')
    feature = {'story':'voice','opportunity':'contests','content':'content','survey':'survey'}.get(kind)
    if kind=='opportunity' and category in ('Seleção privada','Cadastro de reserva'):
        feature='opportunity'
    if not flags.get(feature) or category=='Piso salarial':
        return None
    if kind=='opportunity':
        if category not in ('Concurso público','Processo simplificado','Seleção privada','Cadastro de reserva'):
            return None
        status = data.get('stage')
        if not status or status=='Automático':
            status = ('Consultar na fonte' if not data.get('closes') else
                      'Futuro' if (data.get('opens') or '')>today() else
                      'Inscrições abertas' if today()<=data['closes'] else 'Encerrado')
        data['situation'] = status
    if kind=='content' and category=='Notícia':
        visible, data['tags'] = decision(data,news)
        if listing and not visible:
            return None
    return dict(data,id=row['id'],kind=kind,status=row['status'],demo=False,
                reviewer=row['reviewer'],reviewedAt=row['reviewed_at'],updatedAt=row['updated_at'],
                firstPublishedAt=row['first_published_at'] or row['updated_at'],revision=row['revision'])


def get_record(db,uid,flags,news):
    row = db.execute("SELECT * FROM records WHERE id=? AND status='published' AND demo=0",(uid,)).fetchone()
    record = item(row,flags,news)
    if not record:
        raise Failure(404,'Publicação indisponível.')
    return record


def catalog(db, query, flags, news):
    sizes = dict(q=120,country=20,state=20,city=80,type=60,scope=40,level=60,page=6)
    if (any(k not in sizes or not isinstance(v,str) or len(v)>sizes[k] for k,v in query.items())
            or not re.fullmatch('[0-9]+',query.get('page','1')) or not 1<=int(query.get('page',1))<=100000):
        raise Failure(400,'Filtros inválidos.')
    conditions = ["status='published'","demo=0","kind='content'","json_extract(data,'$.type')!='Piso salarial'"]
    args = []
    db.create_function('normalized',1,normalize)
    for k in ('country','state','city','type','scope','level'):
        if query.get(k) and query[k]!='Todos':
            fallback = "'BR'" if k=='country' else "''"
            clause = f"normalized(coalesce(json_extract(data,'$.{k}'),{fallback}))=?"
            conditions.append("("+clause+" OR json_extract(data,'$.level')='Todos')" if k=='level' else clause)
            args.append(normalize(query[k]))
    terms = set(normalize(query.get('q')).split())
    sql = 'SELECT * FROM records WHERE '+' AND '.join(conditions)+"""
    ORDER BY substr(coalesce(first_published_at,updated_at),1,10) DESC,
    coalesce(json_extract(data,'$.editorialPriority'),2),updated_at DESC,id"""
    items = []
    for row in db.execute(sql,args) if flags['content'] else ():
        entry = item(row,flags,news,True)
        if not entry:
            continue
        if terms:
            text = normalize(' '.join((entry.get(k) or '') for k in ('title','summary','body','sourceName'))
                             +' '+json.dumps(entry.get('tags',[]),ensure_ascii=False))
            if not all(t in text for t in terms):
                continue
        items.append(entry)
    pages = (len(items)+23)//24
    page = min(int(query.get('page',1)),pages or 1)
    selected = items[24*(page-1):24*page]
    for entry in selected:
        entry['views'] = views(db,entry['id']) if flags['statistics'] else None
    return dict(items=selected,total=len(items),page=page,pages=pages,pageSize=24)


def count(db,flags,rules,route,body,ip):
    traffic = route=='traffic'
    limit(db,route+':'+ip,5 if traffic else 40)
    fields = {'source','consentVersion'} if traffic else {'page','recordId','consentVersion'}
    uid = body.get('recordId','')
    if (body.keys()-fields or body.get('consentVersion')!=rules['terms']
            or (traffic and body.get('source') not in rules['sources'])
            or (not traffic and body.get('page') not in rules['pages'])
            or ('recordId' in body and (not isinstance(uid,str) or not 1<=len(uid)<=100))):
        raise Failure(400,'Dados inválidos.')
    if not flags['statistics']:
        return None
    day = today()
    with write(db):
        if traffic:
            db.execute("""INSERT INTO traffic_monthly(month,source,total) VALUES(?,?,1)
                        ON CONFLICT(month,source) DO UPDATE SET total=total+1""",(day[:7],body['source']))
            db.execute("DELETE FROM traffic_monthly WHERE month<=?",(str(int(day[:4])-2)+day[4:7],))
            return None
        if (body['page']=='detalhe')!=bool(uid):
            raise Failure(404,'Página inválida.')
        if uid:
            get_record(db,uid,flags,rules['news'])
        db.execute("""INSERT INTO page_views(day,page,record_id,total) VALUES(?,?,?,1)
                    ON CONFLICT(day,page,record_id) DO UPDATE SET total=total+1""",(day,body['page'],uid))
        return {'views':views(db,uid) if uid else None}
