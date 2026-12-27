"""Owner editorial transactions. Use the schemas exported by the original application."""
from datetime import date
import json
import math
import re
import uuid
from urllib.parse import urlsplit
from classroom import guard
from runtime import Failure, today


def validate(rule, value):
    if 'anyOf' in rule:
        for variant in rule['anyOf']:
            try:
                return validate(variant, value)
            except Failure:
                continue
        raise Failure(400, 'Valor inválido.')
    kind = rule['type']
    if isinstance(kind,list):
        return validate({'anyOf':[dict(rule,type=t) for t in kind]},value)
    if kind == 'object':
        fields = rule['properties']
        guard(type(value) is dict and value.keys() <= fields.keys())
        result = {}
        for key, field in fields.items():
            if key in value:
                result[key] = validate(field, value[key])
            elif 'default' in field:
                result[key] = field['default']
            else:
                guard(key not in rule.get('required', []))
        return result
    if kind == 'array':
        guard(type(value) is list and rule.get('minItems', 0) <= len(value) <= rule['maxItems'])
        return [validate(rule['items'], item) for item in value]
    if kind == 'null':
        guard(value is None)
    elif kind == 'boolean':
        guard(type(value) is bool)
    elif kind in ('integer','number'):
        guard(type(value) in (int,float) and abs(value) <= 2**53-1 and math.isfinite(value))
        guard(kind != 'integer' or int(value) == value)
        guard(rule.get('minimum', -math.inf) <= value <= rule.get('maximum', math.inf))
        guard(value > rule.get('exclusiveMinimum', -math.inf))
    elif kind == 'string':
        guard(isinstance(value, str))
        value = value.strip()
        guard(rule.get('minLength',0) <= len(value.encode('utf-16-le'))//2 <= rule.get('maxLength',12000))
        if 'pattern' in rule:
            guard(re.fullmatch(rule['pattern'],value,re.ASCII))
            if rule['pattern'] == r'^\d{4}-\d{2}-\d{2}$':
                try:
                    date.fromisoformat(value)
                except ValueError:
                    raise Failure(400, 'Data inválida.')
        if rule.get('format') == 'uri':
            try:
                address = urlsplit(value)
                guard(re.match(r'^https?://[^\s\\]+$', value) and address.hostname and
                      address.username is None and (address.port is None or address.port > 0))
            except ValueError:
                raise Failure(400, 'Endereço inválido.')
    else:
        raise Failure(503, 'Contrato editorial indisponível.')
    guard('const' not in rule or value == rule['const'])
    guard('enum' not in rule or value in rule['enum'])
    return value


def parse(kind, body, schemas):
    guard(kind in schemas)
    data = validate(schemas[kind],body)
    if kind == 'story':
        guard(len(set(data['categories'])) == len(data['categories']))
        if data['anonymous']:
            data['author'] = ''
    if kind == 'survey':
        questions = data['questions']
        guard(len({q['id'] for q in questions}) == len(questions))
        guard(all(len(set(q['options'])) == len(q['options']) for q in questions))
    if kind == 'opportunity':
        guard(not data['opens'] or not data['closes'] or data['opens'] <= data['closes'])
    for key, bound in (('lat',90),('lng',180)):
        guard(data.get(key) is None or abs(data[key]) <= bound)
    return data


def unpack(row):
    return dict(json.loads(row['data']),id=row['id'],kind=row['kind'],status=row['status'],
                reviewer=row['reviewer'],reviewedAt=row['reviewed_at'],updatedAt=row['updated_at'],
                firstPublishedAt=row['first_published_at'] or row['updated_at'],revision=row['revision'],
                demo=bool(row['demo']))


def edit(db, method, path, body, actor, schemas, at):
    parts = path.split('/')
    create = method == 'POST' and len(parts) == 2
    review = method == 'POST' and len(parts) == 3 and parts[2] in ('publish','archive')
    guard(create or review or (method == 'PUT' and len(parts) == 3),404)
    ref = str(uuid.uuid4()) if create else parts[1 if review else 2]
    guard(re.fullmatch(r'[a-zA-Z0-9_.:-]{1,160}', ref))
    def get():
        row = db.execute('SELECT * FROM records WHERE id=?',(ref,)).fetchone()
        guard(row,404)
        return unpack(row)
    old = None if create else get()
    if review:
        action = 'published' if parts[2] == 'publish' else 'archived'
        data = old
        if action == 'published':
            guard(body.get('attestation') is True)
            guard(not db.execute("SELECT 1 FROM member_submissions WHERE record_id=? AND status='withdrawn'",
                                 (ref,)).fetchone(),409)
            if old['kind'] not in ('survey','story'):
                if not all(old.get(k) for k in ('sourceUrl','sourceDate','sourceName')):
                    raise Failure(400, 'Informe fonte, link e data de conferência antes de publicar.')
            if old['kind']=='content' and old['type']!='Notícia' and not old.get('summary'):
                raise Failure(400, 'Inclua o explicador em linguagem simples.')
            db.execute("UPDATE records SET status='published',reviewer=?,reviewed_at=?,updated_at=? WHERE id=?",
                       (actor,at,at,ref))
        else:
            db.execute("UPDATE records SET status='archived',updated_at=? WHERE id=?",(at,ref))
    else:
        kind = parts[1]
        guard(create or old['kind']==kind)
        data = parse(kind, body, schemas)
        action = 'created' if create else 'updated'
        if create:
            db.execute("INSERT INTO records(id,kind,data,status,updated_at,demo) VALUES(?,?,?,'draft',?,0)",
                       (ref,kind,json.dumps(data,ensure_ascii=False),at))
        else:
            db.execute("""UPDATE records SET data=?,status='draft',reviewer=NULL,reviewed_at=NULL,
                       updated_at=?,revision=revision+1 WHERE id=?""",(json.dumps(data,ensure_ascii=False),at,ref))
    db.execute("INSERT INTO revisions(record_id,actor,action,data,created_at) VALUES(?,?,?,?,?)",
               (ref,actor,action,json.dumps(data,ensure_ascii=False),at))
    return dict(ok=True) if action=='archived' else get()


def quality(db):
    seen, issues = {}, []
    day = date.fromisoformat(today())
    for row in db.execute("SELECT * FROM records WHERE kind='school' ORDER BY updated_at DESC"):
        data = unpack(row)
        def issue(message, **info):
            issues.append(dict(id=data['id'],title=data['title'],issue=message,**info))
        for key in ('cnpj','inepCode'):
            if data.get(key):
                index = (key,data[key])
                if index in seen:
                    issue('Duplicidade de '+key,other=seen[index])
                else:
                    seen[index] = data['id']
        if not data.get('sourceDate') or (day-date.fromisoformat(data['sourceDate'])).days > 180:
            issue('Fonte sem data ou com mais de 180 dias')
        if data.get('lat') is None or data.get('lng') is None:
            issue('Sem coordenadas: fora da busca por raio')
        if data.get('crosscheck')=='Revisão necessária':
            issue('Divergência entre CNPJ e Censo Escolar')
    return issues
