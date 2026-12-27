"""Owner-only operations, called after owner session and CSRF verification."""
from datetime import datetime, timezone
import json
import re
from classroom import guard
from community import moderate, page_number
from reports import meta
from runtime import features, now, today


def iso():
    return datetime.now(timezone.utc).isoformat(timespec='milliseconds').replace('+00:00','Z')


def view_report(db):
    rows=[dict(r) for r in db.execute("""SELECT substr(day,1,7) label,sum(total) value FROM page_views
          WHERE substr(day,1,7) BETWEEN '2000-01' AND '2099-12' GROUP BY label ORDER BY label""")]
    return dict(total=sum(r['value'] for r in rows),timeline=rows,updatedAt=iso(),
                since=db.execute('SELECT min(day) FROM page_views').fetchone()[0])


def ai_status(db,cfg):
    month=today()[:7]
    start=int(datetime.fromisoformat(month+'-01T00:00:00-03:00').timestamp()*1000)
    cost=db.execute("SELECT coalesce(sum(cost_microusd),0) FROM ai_usage WHERE billing_mode='paid' AND at>=?",
                    (start,)).fetchone()[0]
    rate=max(8,float(cfg.get('accountingBrlPerUsd',8)))
    budget=max(0,min(25,float(cfg.get('monthlyBudgetBrl',25))))
    monthly=dict(month=month,estimatedBrl=cost/1e6*rate,budgetBrl=budget,accountingBrlPerUsd=rate,
                 costMicrousd=cost,limitMicrousd=int(1e6*budget/rate))
    return dict(configured=False,paused=meta(db,'ai-owner-paused') is True,spending=dict(monthly=monthly))


def profile(db,method,body,user,idle,rules):
    uid=user['id']
    row=db.execute('SELECT value FROM metadata WHERE key=?',('owner-avatar:'+uid,)).fetchone()
    old=row[0] if row else ''
    if method=='GET':
        return dict(name=user['name'],idleMinutes=idle,avatar=old)
    guard(method=='PUT' and set(body)=={'name','avatar','idleMinutes'})
    name,avatar,minutes=body['name'],body['avatar'],body['idleMinutes']
    guard(isinstance(name,str) and 1<=len(name.strip())<=60 and type(minutes)==int and minutes in rules['idle'])
    if avatar not in ('',old):
        from avatar import clean
        avatar=clean(avatar)
    db.execute('UPDATE admin_users SET name=? WHERE id=?',(name.strip(),uid))
    db.executemany('INSERT OR REPLACE INTO metadata VALUES(?,?)',
                   [('owner-avatar:'+uid,avatar),('owner-idle:'+uid,str(minutes))])
    return dict(name=name.strip(),avatar=avatar,idleMinutes=minutes)


def handle_admin(db,method,path,query,body,state,rules,cfg):
    user=state['user']
    if path=='automation/pause' and method=='POST':
        guard(set(body)=={'paused'} and type(body['paused']) is bool)
        db.execute("INSERT OR REPLACE INTO metadata VALUES('ai-owner-paused',?)",(json.dumps(body['paused']),))
        return body
    if path.startswith('records/') and method in ('POST','PUT'):
        from editorial import edit
        return edit(db,method,path,body,user['name'],rules['schemas'],iso())
    if path=='quality' and method=='GET':
        from editorial import quality
        return quality(db)
    def rows(sql,*args):
        return [dict(r) for r in db.execute(sql,args)]
    if path=='profile':
        return profile(db,method,body,user,state['idleMinutes'],rules)
    if path=='settings' and method in ('GET','PUT'):
        if method=='PUT':
            flags=body.get('features')
            guard(set(body)=={'features'} and isinstance(flags,dict) and set(flags)==set(rules['features'])
                  and all(type(v)==bool for v in flags.values()))
            saved=meta(db,'site-settings-v2')
            saved['features']=flags
            db.execute("INSERT OR REPLACE INTO metadata VALUES('site-settings-v2',?)",(json.dumps(saved),))
        return dict(features=features(db,rules),contactEmail=cfg['contact'])
    if method=='GET':
        if path=='changelog':
            return rules['adminVersions']
        if path=='views':
            return view_report(db)
        if path=='dashboard':
            latest=rows('SELECT day,status,finished_at FROM ai_daily_runs ORDER BY started_at DESC LIMIT 1')
            return dict(release=rules['adminVersions'],views=view_report(db),ai=ai_status(db,cfg),
                records=rows('SELECT kind,status,count(*) total FROM records WHERE demo=0 GROUP BY kind,status'),
                instagram=dict(configured=False),encryptedBackup=meta(db,'encrypted-backup-status') or None,
                latest=latest[0] if latest else None)
        if path=='automation':
            return dict(jobs=rows('SELECT * FROM imports ORDER BY started_at DESC LIMIT 30'),
                        sources=[],ai=ai_status(db,cfg),daily=rows('SELECT * FROM ai_daily_runs ORDER BY day DESC LIMIT 30'))
        if path=='costs':
            data=rows("""SELECT strftime('%Y-%m-%d',at/1000,'unixepoch','-3 hours') day,purpose,model,
               count(*) calls,sum(input_tokens) input,sum(output_tokens) output,sum(cost_microusd)/1000000.0 usd,
               sum(CASE WHEN measured=0 THEN cost_microusd ELSE 0 END)/1000000.0 uncertainUsd
               FROM ai_usage WHERE billing_mode='paid' AND at>? GROUP BY day,purpose,model ORDER BY day DESC LIMIT 180""",
               now()-90*86400000)
            return dict(rows=data,instagramAiUsd=0,scope='Somente este portal. Valores estimados.')
        if path=='instagram':
            page=page_number(query)
            status=query.get('status',[''])[0]
            guard(re.fullmatch('[a-z-]{0,30}',status))
            extra,args=(' WHERE status=?',[status]) if status else ('',[])
            queue=rows('SELECT * FROM instagram_queue'+extra+' ORDER BY publication_seq DESC LIMIT 24 OFFSET ?',
                       *args,(page-1)*24)
            for row in queue:
                row['payload']=json.loads(row['payload'])
            return dict(state=dict(meta(db,'instagram-settings'),configured=False),page=page,queue=queue,
                        total=db.execute('SELECT count(*) FROM instagram_queue'+extra,args).fetchone()[0],
                        events=rows('SELECT action,at,detail FROM instagram_events ORDER BY id DESC LIMIT 20'))
        if path=='instagram/profile':
            return meta(db,'instagram-profile') or dict(profile=None,posts=[],updatedAt=None)
        if re.fullmatch('records/(story|content|survey|opportunity|school)',path):
            items=[]
            for row in db.execute("""SELECT r.*,coalesce(p.n,0) visits FROM records r LEFT JOIN
               (SELECT record_id,sum(total) n FROM page_views GROUP BY record_id) p ON p.record_id=r.id
               WHERE r.kind=? ORDER BY updated_at DESC""",(path[8:],)):
                items.append(dict(json.loads(row['data']),id=row['id'],kind=row['kind'],status=row['status'],
                     reviewer=row['reviewer'],reviewedAt=row['reviewed_at'],updatedAt=row['updated_at'],
                     firstPublishedAt=row['first_published_at'] or row['updated_at'],revision=row['revision'],
                     demo=bool(row['demo']),views=row['visits']))
            return items
    if method=='DELETE' and re.fullmatch('stories/[a-zA-Z0-9_-]{1,160}',path):
        guard(body=={'confirmation':'EXCLUIR'})
        ref=path[8:]
        guard(db.execute("SELECT id FROM records WHERE id=? AND kind='story'",(ref,)).fetchone(),404)
        db.execute('DELETE FROM revisions WHERE record_id=?',(ref,))
        db.execute("DELETE FROM records WHERE id=? AND kind='story'",(ref,))
        return dict(ok=True)
    return moderate(db,method,path,query,body,user['id'],rules)
