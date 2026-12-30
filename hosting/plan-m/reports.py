"""Read-only public aggregates over the original tables. No outbound calls."""
import json
import re
from datetime import datetime, timezone
from collections import Counter
from catalog import decision
from runtime import Failure, today, digest

CATEGORIES=['','Notícia','Legislação','Piso salarial','Plano de carreira','Conselho de educação',
            'Relatos','Pesquisas publicadas','Concurso público','Processo simplificado']


def serial(s):
    if not re.fullmatch(r'20[0-9]{2}-(?:0[1-9]|1[0-2])',s):
        raise Failure(400,'Mês inválido.')
    return int(s[:4])*12+int(s[-2:])-1


def month(n):
    return f'{n//12:04}-{n%12+1:02}'


def entries(counts,minimum=1,chronological=False):
    key=(lambda x:x[0]) if chronological else (lambda x:(-x[1],x[0]))
    return [dict(label=k,value=v) for k,v in sorted(counts.items(),key=key) if v>=minimum]


def meta(db,key):
    row=db.execute('SELECT value FROM metadata WHERE key=?',(key,)).fetchone()
    try:
        return json.loads(row[0]) if row else {}
    except (ValueError,TypeError):
        return {}


def social(db,period):
    rows=db.execute("""SELECT day,followers,details FROM instagram_metrics WHERE substr(day,1,7)
                    BETWEEN ? AND ? ORDER BY day DESC LIMIT 740""",period).fetchall()
    history=[]
    for row in rows:
        posts=json.loads(row['details']).get('posts',[])
        measured=[p['views'] for p in posts if type(p.get('views')) in (int,float)]
        history.append(dict(day=row['day'],followers=row['followers'],views=sum(measured) if measured else None,
                            measuredPosts=len(measured)))
    current=rows[0]['followers'] if rows else None
    prior=next((r['followers'] for r in rows[1:] if r['followers'] is not None),None)
    details=json.loads(rows[0]['details']) if rows else {}
    groups={}
    posts=[]
    for raw in details.get('posts',[]):
        post={k:raw[k] for k in ('id','category','publishedAt','reach','views','shares','saved',
              'profile_visits','total_interactions') if k in raw}
        posts.append(post)
        hour=db.execute("SELECT strftime('%Hh',?,'-3 hours')",(post.get('publishedAt'),)).fetchone()[0]
        label=f"{post.get('category')} · {hour}"
        group=groups.setdefault(label,dict(label=label,posts=0,views=None,shares=None,saved=None))
        group['posts']+=1
        for k in ('views','shares','saved'):
            if type(post.get(k)) in (int,float):
                group[k]=(group[k] or 0)+post[k]
    def buckets(column,expression):
        condition="status='published'" if column=='updated_at' else "planned_at IS NOT NULL"
        return [dict(row) for row in db.execute(f"""SELECT {expression} label,count(*) value FROM instagram_queue
          WHERE {condition} AND substr({column},1,7) BETWEEN ? AND ? GROUP BY label ORDER BY label""",period)]
    return dict(available=current is not None or bool(posts),day=rows[0]['day'] if rows else None,
                followers=current,growth=current-prior if current is not None and prior is not None else None,
                reason=details.get('error') or ('Métricas oficiais de até 20 posts recentes. Dados indisponíveis não são estimados.'
                if rows else 'A primeira coleta de métricas oficiais ainda não foi concluída. Nenhum dado é estimado.'),
                groups=list(groups.values()),posts=posts,history=history,portalClicks=None,
                publications=buckets('updated_at','substr(updated_at,1,10)'),
                actualHours=buckets('updated_at',"strftime('%Hh',updated_at,'-3 hours')"),
                plannedHours=buckets('planned_at',"strftime('%Hh',planned_at,'-3 hours')"))


def impact(db,period,state,category,flags):
    news=[]
    if flags['content'] and category in ('','Notícia'):
        news=[dict(r) for r in db.execute("""SELECT r.id,json_extract(r.data,'$.title') title,sum(p.total) reads
          FROM page_views p JOIN records r ON r.id=p.record_id WHERE r.status='published' AND r.demo=0 AND r.kind='content'
          AND json_extract(r.data,'$.type')='Notícia' AND (?='' OR json_extract(r.data,'$.state')=?)
          AND substr(p.day,1,7) BETWEEN ? AND ? GROUP BY r.id HAVING reads>0 ORDER BY reads DESC,r.id LIMIT 3""",
          (state,state,*period))]
    snapshot=meta(db,'instagram-profile') or {}
    feed=None
    start,end=period
    if isinstance(snapshot,dict) and isinstance(snapshot.get('posts'),list):
        day=str(snapshot.get('updatedAt',''))[:10]
        posts=[p for p in snapshot['posts'][:50] if isinstance(p,dict) and start<=str(p.get('timestamp',''))[:7]<=end]
        def aggregate(field):
            nums=[p[field] for p in posts if type(p.get(field))==int and p[field]>=0]
            return dict(sum=sum(nums),samples=len(nums)) if nums else None
        if re.fullmatch(r'\d{4}-\d{2}-\d{2}',day) and start<=day[:7]<=end and posts:
            feed=dict(day=day,likes=aggregate('like_count'),comments=aggregate('comments_count'))
    return dict(news=news,feed=feed)


def editorial_counts(report):
    return {key:report[key] for key in ('from','to','total','stories','surveys','types','places','timeline')}


def editorial_digest(report):
    return digest(json.dumps(editorial_counts(report),ensure_ascii=False,separators=(',',':')))


def registrations(db):
    result=[]
    rest=0
    for label,value in db.execute("SELECT x.value,count(*) FROM members m JOIN metadata x ON x.key='registration-city:'||m.id WHERE m.status='active' GROUP BY x.value ORDER BY count(*) DESC,x.value"):
        if value<5:
            rest+=value
        else:
            result.append(dict(label=label,value=value))
    if rest:
        result.append(dict(label='Outras',value=rest))
    return result


def statistics(db,rules,flags,query):
    if not flags['statistics']:
        raise Failure(404,'Estatísticas desativadas.')
    if query.keys()-{'from','to','state','category'} or any(len(v)!=1 for v in query.values()):
        raise Failure(400,'Filtros inválidos.')
    end=serial(query.get('to',['' if query else today()[:7]])[0])
    start=serial(query.get('from',[''])[0]) if query else end-11
    state=query.get('state',[''])[0]
    category=query.get('category',[''])[0]
    if not 0<=end-start<24 or (state and state not in rules['states']) or category not in CATEGORIES:
        raise Failure(400,'Período ou filtros inválidos.')
    period=(month(start),month(end))
    types,places,categories,topics,areas,months=(Counter() for _ in range(6))
    timeline=Counter({month(i):0 for i in range(start,end+1)})
    kinds={'story':'voice','content':'content','survey':'survey','opportunity':'contests'}
    stories=surveys=0
    listing=Counter()
    listed_months=timeline.copy()
    for row in db.execute("""SELECT kind,data,substr(coalesce(first_published_at,updated_at),1,7) AS m
              FROM records WHERE status='published' AND demo=0 AND
              substr(coalesce(first_published_at,updated_at),1,7) BETWEEN ? AND ? ORDER BY updated_at DESC""",period):
        kind=row['kind']
        if not flags.get(kinds.get(kind)):
            continue
        data=json.loads(row['data'])
        label={'story':'Relatos','survey':'Pesquisas publicadas'}.get(kind,data.get('type') or 'Outros')
        if (kind=='opportunity' and label not in ('Concurso público','Processo simplificado')
            or kind=='content' and label=='Piso salarial' or category and label!=category
            or state and state!=data.get('state')):
            continue
        if kind=='content' and decision(data,rules['news'])[0]:
            listing[label]+=1
            listed_months[row['m']]+=1
        stories+=int(kind=='story')
        surveys+=int(kind=='survey')
        if kind=='story':
            categories.update(data.get('categories') or ['Sem categoria'])
        types[label]+=1
        places[data.get('state') or ('Internacional' if (data.get('country') or 'BR')!='BR' else 'Nacional / não informado')]+=1
        timeline[row['m']]+=1
    feature={'jobs':'opportunity','news':'content','law':'content','salary':'content','contests':'contests','search':'search'}
    for row in db.execute('SELECT * FROM statistics_queries WHERE month BETWEEN ? AND ?',period):
        if not flags.get(feature.get(row['topic'])) or state and row['state']!=state:
            continue
        topics[rules['topics'].get(row['topic'],'Educação')]+=row['total']
        areas[row['state']]+=row['total']
        months[row['month']]+=row['total']
    traffic=[dict(r) for r in db.execute("""SELECT source label,sum(total) value FROM traffic_monthly
      WHERE month BETWEEN ? AND ? GROUP BY source ORDER BY value DESC,source""",period)]
    result={'from':period[0],'to':period[1],'state':state,'category':category,'total':sum(types.values()),
            'stories':stories,'surveys':surveys,'types':entries(types),'storyCategories':entries(categories),
            'places':entries(places),'timeline':entries(timeline,0,True),'queryTopics':entries(topics,5),
            'registrationPlaces':registrations(db) if flags['statistics'] else [],'queryPlaces':entries(areas,5),'queryTimeline':entries(months,5,True),'minimumQueryCount':5,'trafficSources':traffic}
    result['listing']=dict(total=sum(listing.values()),types=entries(listing),timeline=entries(listed_months,0,True))
    stored=meta(db,'statistics-ai') or {}
    signature=digest(json.dumps(result,ensure_ascii=False,separators=(',',':')))
    matches=(stored.get('digest')==signature if stored.get('schemaVersion')==2
             else stored.get('schemaVersion')==3 and stored.get('digest')==editorial_digest(result))
    result['insight']=stored if matches and not state and not category else None
    reads=[dict(r) for r in db.execute("""SELECT substr(day,1,7) label,sum(total) value FROM page_views
          WHERE substr(day,1,7) BETWEEN ? AND ? GROUP BY label ORDER BY label""",period)]
    result['views']=dict(total=sum(r['value'] for r in reads),timeline=reads,
        since=db.execute('SELECT min(day) FROM page_views').fetchone()[0],
        updatedAt=datetime.now(timezone.utc).isoformat(timespec='milliseconds').replace('+00:00','Z'))
    result['instagram']=social(db,period)
    result['impact']=impact(db,period,state,category,flags)
    return result
