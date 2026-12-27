"""School directory, always a separate read-only SQLite file."""
from contextlib import closing
import json
import re
import sqlite3
from http.client import HTTPSConnection
from catalog import normalize
from runtime import Failure


def check(ok):
    if not ok:
        raise Failure(400,'Confira o filtro de escolas.')


def postal(cep,states):
    check(re.fullmatch('[0-9]{8}',cep))
    client=HTTPSConnection('viacep.com.br',timeout=8)
    try:
        client.request('GET','/ws/'+cep+'/json/')
        response=client.getresponse()
        data=json.loads(response.read(8193)) if response.status==200 else {}
        if data.get('erro'):
            raise Failure(404,'CEP não encontrado.')
        if data.get('uf') in states and isinstance(data.get('localidade'),str) and 1<=len(data['localidade'])<=100:
            return dict(state=data['uf'],city=data['localidade'])
    except (ValueError,OSError,AttributeError):
        pass
    finally:
        client.close()
    raise Failure(502,'Serviço de CEP indisponível. Escolha cidade e estado.')


def school(row):
    if not row:
        raise Failure(404,'Estabelecimento não encontrado.')
    lat,lng=row['latitude'],row['longitude']
    location=dict(lat=lat,lng=lng,source='IBGE · CNEFE 2022') if None not in (lat,lng) else None
    return dict(id=row['id'],name=row['name'] or 'Nome não informado na base',
                phones=list(dict.fromkeys(x for x in (row['phone'],row['phone2']) if x)),
                email=row['email'],address=row['address'],location=location)


def search(file,action,query,states):
    if action.startswith('cep/'):
        return postal(action[4:],states)
    if not file.is_file() or file.is_symlink():
        raise Failure(503,'Base temporariamente indisponível.')
    check(all(len(v)==1 for v in query.values()))
    params={k:v[0] for k,v in query.items()}
    with closing(sqlite3.connect(file.resolve().as_uri()+'?mode=ro',uri=True)) as db:
        db.row_factory=sqlite3.Row
        db.executescript('PRAGMA query_only=ON; PRAGMA trusted_schema=OFF; PRAGMA cache_size=-4096; PRAGMA mmap_size=0;')
        return directory(db,action,params,states)


def directory(db,action,params,states):
    def rows(sql,args=()):
        return [dict(row) for row in db.execute(sql,args)]
    def scalar(sql,args=()):
        row=db.execute(sql,args).fetchone()
        return row[0] if row else None
    state=params.get('state')
    if action=='metadata':
        data=json.loads(scalar("SELECT value FROM school_metadata WHERE key='dataset'"))
        result={k:data.get(k) for k in ('importedAt','missingNames','source','coverage')}
        return dict(result,total=data['imported'],states=rows('SELECT state,total FROM school_states ORDER BY state'),
                    geocoding=json.loads(scalar("SELECT value FROM school_metadata WHERE key='geocoding'") or 'null'))
    if action=='cities':
        check(set(params)=={'state'} and state in states)
        return rows('SELECT city,total FROM school_cities WHERE state=? ORDER BY city_key',(state,))
    geo=any(r[1]=='latitude' for r in db.execute('PRAGMA table_info(schools)'))
    fields='id,name,phone,phone2,email,address,'+('latitude,longitude' if geo else 'NULL latitude,NULL longitude')
    if action.startswith('item/'):
        uid=action[5:]
        check(re.fullmatch('[0-9]{1,9}',uid) and 1<=int(uid)<=100000000)
        return school(db.execute('SELECT '+fields+' FROM schools WHERE id=?',(int(uid),)).fetchone())
    if action not in ('','map'):
        raise Failure(404,'Área indisponível.')
    bounds={'south','north','west','east'}
    check(not params.keys()-{'scope','state','city'}-(bounds if action=='map' else {'page'}))
    scope=params.get('scope','country')
    city=params.get('city','').strip()
    check(scope in ('city','state','country') and (state in states or state is None and scope=='country'))
    check(1<=len(city)<=100 or 'city' not in params and scope!='city')
    clause,args='1=1',()
    if scope!='country':
        clause,args='state=?',(state,)
    if scope=='city':
        clause+=' AND city_key=?'
        args+=(normalize(city),)
    total=scalar('SELECT count(*) FROM schools WHERE '+clause,args)
    if action=='map':
        check(bounds<=params.keys())
        south,north,west,east=[float(params[k]) for k in ('south','north','west','east')]
        check(-90<=south<=north<=90 and -180<=west<=east<=180)
        if not geo:
            return dict(total=total,located=0,visible=0,limited=False,items=[])
        located=scalar('SELECT count(*) FROM schools WHERE '+clause+' AND latitude IS NOT NULL',args)
        selection=clause+' AND latitude BETWEEN ? AND ? AND longitude BETWEEN ? AND ?'
        args+=(south,north,west,east)
        visible=scalar('SELECT count(*) FROM schools WHERE '+selection,args)
        items=rows('SELECT id,latitude lat,longitude lng FROM schools WHERE '+selection+' ORDER BY id LIMIT 4000',args)
        return dict(total=total,located=located,visible=visible,limited=visible>len(items),items=items)
    page=int(params.get('page',1))
    check(1<=page<=100000)
    pages=(total+23)//24
    page=min(page,pages or 1)
    items=[school(r) for r in db.execute('SELECT '+fields+' FROM schools WHERE '+clause+' ORDER BY id LIMIT 24 OFFSET ?',
                                        args+(24*(page-1),))]
    return dict(total=total,pages=pages,page=page,pageSize=24,items=items)
