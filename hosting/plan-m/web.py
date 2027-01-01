"""One request per CGI execution. Only private, explicitly configured data paths."""
import hmac
import json
import re
import sys
import os
from http.cookies import SimpleCookie
from pathlib import Path
from urllib.parse import parse_qs, unquote
from contextlib import closing
from accounts import login, logout, session
from catalog import catalog, count, get_record, item, views
from runtime import Failure, connect, digest, features, limit, now, write


def public(db, rules, flags, path, query, cfg):
    if path=='health':
        return {'ok':True}
    if path=='config':
        from gemini import switches
        return dict(features=flags, contactEmail=cfg['contact'], demo=False,
                    ai=switches(cfg.get('ai',{})))
    if path=='versions' and flags['versions']:
        return rules['versions']
    if path=='diagnostics' and flags['versions']:
        import ig_queue
        latest=db.execute("""SELECT started_at,finished_at,status FROM ai_daily_runs
                              ORDER BY started_at DESC LIMIT 1""").fetchone()
        ig=ig_queue.settings(db)
        return dict(status='operational',editorial=dict(latest) if latest else None,
                    schedule='08:00 America/Sao_Paulo',instagram=dict(
                    enabled=ig['enabled'],mode=ig['mode'],configured=bool(cfg.get('publisher'))))
    if path=='statistics':
        from reports import statistics
        return statistics(db,rules,flags,query)
    if path=='discussion' and flags['content']:
        ids=query.get('id',[])
        if not 1<=len(ids)<=100 or not all(1<=len(i)<=160 for i in ids):
            raise Failure(400,'Identificadores inválidos.')
        rows=[dict(row) for uid in ids for row in db.execute("""SELECT r.id,
          (SELECT count(*) FROM article_comments WHERE record_id=r.id AND status='approved') comments,
          (SELECT count(*) FROM classroom_saves WHERE record_id=r.id) saves
          FROM records r WHERE r.id=? AND r.kind='content' AND r.status='published' AND r.demo=0""",(uid,))]
        comments=[]
        if len(rows)==1 and query.get('read')==['1']:
            comments=[dict(row) for row in db.execute("""SELECT id,body,created_at FROM article_comments
              WHERE record_id=? AND status='approved' ORDER BY created_at DESC LIMIT 50""",(rows[0]['id'],))]
        return dict(rows=rows,items=comments)
    if path=='catalog/content':
        if any(len(v)!=1 for v in query.values()):
            raise Failure(400,'Filtro repetido.')
        return catalog(db,{k:v[0] for k,v in query.items()},flags,rules['news'])
    method,_,uid=path.partition('/')
    if method=='records' and uid in ('content','opportunity','survey','story','contests','school'):
        if uid=='school':
            return []
        rows=db.execute("""SELECT * FROM records WHERE kind=? AND status='published' AND demo=0
         ORDER BY coalesce(first_published_at,updated_at) DESC,id""",
         ('opportunity' if uid=='contests' else uid,))
        return [entry for row in rows if (entry:=item(row,flags,rules['news']))
                and (uid!='contests' or entry.get('type') in ('Concurso público','Processo simplificado'))]
    if method in ('record','views','history') and 1<=len(uid)<=160:
        entry=get_record(db,uid,flags,rules['news'])
        if method=='history':
            result=[]
            for row in db.execute("""SELECT actor,created_at,data FROM revisions WHERE record_id=?
                    AND action='published' ORDER BY id DESC LIMIT 20""",(uid,)):
                data=json.loads(row['data'])
                result.append(dict(reviewer=row['actor'],date=row['created_at'],title=data.get('title'),
                                   sourceUrl=data.get('sourceUrl'),summary=data.get('summary','')))
            return result
        if method=='views' and not flags['statistics']:
            raise Failure(404,'Estatísticas indisponíveis.')
        return dict({} if method=='views' else entry,views=views(db,uid) if flags['statistics'] else None)
    raise Failure(404,'Área indisponível.')


def dispatch(db, rules, cfg, env, stream):
    method=env['REQUEST_METHOD']
    if method not in ('GET','POST','PUT','DELETE'):
        raise Failure(405,'Método indisponível.')
    if env.get('HTTPS','').lower() not in ('on','1') or 'https://'+env.get('HTTP_HOST','')!=cfg['origin']:
        raise Failure(403,'Este acesso requer HTTPS.')
    url=env['REQUEST_URI'].partition('?')[0]
    if not url.startswith('/api/') or len(url)>640:
        raise Failure(404,'Área indisponível.')
    path=unquote(url[5:]).rstrip('/')
    ip=env['REMOTE_ADDR']
    flags=features(db,rules)
    write_op=method!='GET'
    body={}
    if write_op:
        if env.get('HTTP_ORIGIN')!=cfg['origin'] or env.get('HTTP_SEC_FETCH_SITE')=='cross-site':
            raise Failure(403,'Origem inválida.')
        if env.get('CONTENT_TYPE','').split(';')[0].strip().lower()!='application/json':
            raise Failure(415,'Tipo inválido.')
        length=int(env.get('CONTENT_LENGTH') or 0)
        max_size=460800 if path=='admin/profile' else 624640 if path=='member/space' else 133120 if path.startswith('member/') else 102400
        if path in ('views','traffic'):
            max_size=1024
        if not 0<=length<=max_size:
            raise Failure(413,'Tamanho inválido.')
        body=json.loads(stream.read(length)) if length else {}
        if type(body)!=dict:
            raise Failure(400,'Dados inválidos.')
    if method=='POST' and path in ('traffic','views'):
        cookies=SimpleCookie(env.get('HTTP_COOKIE',''))
        raw=cookies['voz_member'].value if 'voz_member' in cookies else ''
        member=session(db,False,raw,rules,cfg.get('mfaKey'))['user']
        if not member or member.get('termsVersion')!=rules['terms']:
            raise Failure(403,'Aceite da conta necessário.')
        value=count(db,flags,rules,path,body,ip)
        return (204 if value is None else 200),value,None
    owner=path.startswith('admin/')
    trial=path=='agent/trial' and method=='POST'
    agent=trial or (path=='agent/conversation' and method=='POST')
    if not owner and not path.startswith('member/') and not agent:
        if write_op:
            raise Failure(404,'Área indisponível.')
        query=parse_qs(env.get('QUERY_STRING',''),keep_blank_values=True,max_num_fields=105)
        if path!='health':
            limit(db,'public:'+ip,240)
        if path=='schools' or path.startswith('schools/'):
            from radar import search
            if not flags['school']:
                raise Failure(404,'Radar indisponível.')
            limit(db,'schools:'+ip,120)
            if path.startswith('schools/cep/'):
                limit(db,'cep:'+ip,15)
            return 200,search(cfg['schools'],path[8:],query,rules['states']),None
        return 200,public(db,rules,flags,path,query,cfg),None
    if owner and not cfg.get('admin') or not owner and not flags['members']:
        raise Failure(403,'Acesso indisponível.')
    limit(db,('admin:' if owner else 'member:')+ip,120)
    name='voz_session' if owner else 'voz_member'
    prefix='/api/admin' if owner else '/api'
    action=path[6:] if owner else path[7:]
    if owner and action.startswith('auth/'):
        action=action[5:]
    elif owner:
        action='admin/'+action
    cookies=SimpleCookie(env.get('HTTP_COOKIE',''))
    raw=cookies[name].value if name in cookies else ''
    key=cfg.get('mfaKey')
    def cookie(value):
        return f'{name}={value}; Path={prefix}; HttpOnly; Secure; SameSite=Strict; Max-Age={28800 if value else 0}'
    state=session(db,owner,raw,rules,key)
    if method=='GET' and action=='session':
        return 200,state,None
    if write_op and state['user'] and not hmac.compare_digest(state['csrf'],env.get('HTTP_X_CSRF_TOKEN','')):
        raise Failure(403,'Sessão inválida.')
    if method=='POST' and action=='login':
        token=login(db,body,owner,ip,key,raw)
        return 200,session(db,owner,token,rules,key),cookie(token)
    if not owner and method=='POST' and action.startswith('recovery/'):
        from mailer import deliver
        from recovery import handle as recovery
        return recovery(db,action[9:],body,ip,cfg,deliver)
    if not owner and method=='POST' and action=='recover':
        raise Failure(410,'Atualize a página para recuperar a senha em etapas.')
    if not owner and method=='POST' and action in ('register','email-code'):
        from mailer import account
        status,data,token=account(db,action,body,ip,cfg,rules)
        return status,data,cookie(token) if token else None
    if not state['user'] and not trial:
        raise Failure(401,'Entre para continuar.')
    if path=='member/registration' and method=='POST':
        from mailer import registration
        place=registration(body.get('place'))
        db.execute('INSERT OR REPLACE INTO metadata(key,value) VALUES(?,?)',('registration-city:'+state['user']['id'],place))
        return 200,dict(ok=True),None
    if path=='member/accept-terms' and method=='POST':
        if body!={'termsVersion':rules['terms']}:
            raise Failure(400,'Versão inválida.')
        db.execute('INSERT OR IGNORE INTO member_terms VALUES(?,?,?)',(state['user']['id'],rules['terms'],now()))
        return 200,dict(ok=True),None
    if trial and state['user']:
        raise Failure(409,'Reabra a conversa na sua conta.')
    if agent:
        if length>32768:
            raise Failure(413,'A conversa excedeu o limite.')
        limit(db,('trial-attempt:' if trial else 'agent:')+ip,10)
        from conversation import respond
        return 200,respond(db,cfg,rules,flags,body,ip,raw,None if trial else state['user']['id']),None
    if method=='POST' and action=='logout':
        logout(db,owner,raw)
        return 200,dict(ok=True),cookie('')
    if write_op and (not owner or action=='activity'):
        table='admin_session_activity' if owner else 'member_sessions'
        db.execute('UPDATE '+table+' SET last_activity=? WHERE token=?',(now(),digest(raw)))
    if method=='POST' and action=='activity':
        return 200,session(db,owner,raw,rules,key) if owner else dict(ok=True),None
    if owner:
        from management import handle_admin
        query=parse_qs(env.get('QUERY_STRING',''),keep_blank_values=True,max_num_fields=8)
        with write(db):
            current=session(db,True,raw,rules,key)
            if not current['user'] or current['user']['id']!=state['user']['id']:
                raise Failure(401,'Sessão encerrada.')
            result=handle_admin(db,method,path[6:],query,body,current,rules,cfg)
        created=method=='POST' and path in {'admin/records/'+kind for kind in rules['schemas']}
        if method=='POST' and path in ('admin/automation/run','admin/instagram/profile/refresh'):
            return 202,result,None
        return (201 if created else 200),result,None
    if method=='POST' and action in ('mfa/start','mfa/confirm'):
        from accounts import enroll
        data,token=enroll(db,rules,key,raw,state['user']['id'],action,body)
        return 200,data,cookie(token) if token else None
    if action=='comment' and method=='POST':
        limit(db,'comments:'+state['user']['id'],8,3600000)
    from classroom import handle
    with write(db):
        current=session(db,False,raw,rules,key)
        if not current['user'] or current['user']['id']!=state['user']['id']:
            raise Failure(401,'Sessão encerrada.')
        status,data=handle(db,method,action,body,current['user'],flags,key,rules,cfg.get('inboxPath'))
    return status,data,None


def configuration(folder,domain_probe=False):
    if folder.name.startswith('app-'):
        from credentials import web_config
        return web_config(folder,Path.home().resolve()/'voz-professor-migracao'/'runtime')
    cfg=json.loads((folder/'settings.json').read_text(encoding='utf8'))
    if domain_probe:
        from credentials import ORIGIN,restricted,require
        restricted(folder)
        require(folder.parent==Path.home().resolve()/'voz-professor-migracao' and
                folder.name.startswith('tmp') and cfg['origin']==ORIGIN and cfg['contact']=='probe@example.invalid')
    elif not re.fullmatch(r'https://[a-z0-9-]+\.[a-z0-9]+\.meusitehostgator\.com\.br',cfg['origin']):
        raise Failure(503,'Configuração indisponível.')
    cfg['schools']=folder/'schools.sqlite'
    cfg['mfaKey']=(folder/'mfa.key').read_bytes()
    if len(cfg['mfaKey'])!=32:
        raise Failure(503,'Configuração indisponível.')
    return cfg


def main(rules,folder,*,domain_probe=False):
    headers=['Content-Type: application/json; charset=utf-8','Cache-Control: no-store',
             'X-Content-Type-Options: nosniff',"Content-Security-Policy: default-src 'none'; frame-ancestors 'none'"]
    try:
        try:
            cfg=configuration(folder,domain_probe)
        except Exception:
            raise Failure(503,'Configuração indisponível.') from None
        with closing(connect(folder/'portal.sqlite')) as db:
            path=os.environ['REQUEST_URI'].partition('?')[0]
            if (not path.startswith('/api/') or path.startswith('/api/admin/media/')
                    or path.startswith('/api/admin/instagram/') and path.endswith('/image')):
                from delivery import serve
                sys.stdout.buffer.write(serve(db,rules,cfg,os.environ,folder))
                return
            status,value,header=dispatch(db,rules,cfg,os.environ,sys.stdin.buffer)
        if header:
            headers.append('Set-Cookie: '+header)
    except Failure as ex:
        status,value=ex.status,dict(error=ex.message)
    except (ValueError,UnicodeError):
        status,value=400,dict(error='Entrada inválida.')
    except Exception:
        status,value=503,dict(error='Serviço temporariamente indisponível.')
    sys.stdout.buffer.write(('\r\n'.join(['Status: '+str(status)]+headers)+'\r\n\r\n').encode()+
                            (b'' if status==204 else json.dumps(value,allow_nan=False).encode()))
