"""Authenticated educational assistant. Only public catalogue excerpts leave the host."""
from datetime import date, timedelta, datetime, timezone
import json
import math
import re
import sys
from urllib.parse import urlsplit
import zipfile
from accounts import session
from catalog import normalize
from classroom import guard
from gemini import generate
from runtime import Failure, features, today, write


def parse(body,rules):
    q=dict(history=[],state='',city='',focus=[])
    q.update(body)
    guard(set(q)<=set('area message history city state focus document consent eligible statisticsConsent termsVersion'.split()))
    guard(all(q.get(k) is True for k in ('consent','eligible','statisticsConsent')) and q.get('termsVersion')==rules['terms'])
    guard(isinstance(q.get('area'),str) and q['area'] in rules['agent']['areas'])
    guard(q['state'] in ['',*rules['states']] and isinstance(q['city'],str) and len(q['city'])<=80)
    guard(not q['city'] or (q['state'] and all(c.isalpha() or c in " .'’-" for c in q['city'])))
    guard(q['focus']==[] and ('document' not in q or q['area']=='contests'))
    guard(isinstance(q['history'],list) and len(q['history'])<=6)
    def check(text,size):
        guard(isinstance(text,str) and 2<=len(text.strip())<=size)
        if re.search(r'[\w.+-]+@[\w.-]+\.[a-z]{2,}|\d{3}\.\d{3}\.\d{3}-\d{2}|\d{9,}|\d{5}-\d{4}',text,re.I):
            raise Failure(400,'Retire e-mail, telefone e documentos pessoais da conversa.')
    check(q.get('message'),1000)
    if 'document' in q:
        check(q['document'],2500)
    for turn in q['history']:
        guard(type(turn) is dict and set(turn)=={'role','text'} and turn['role'] in ('user','assistant'))
        check(turn['text'],1000)
    return q


def guide(q,policy):
    s=normalize(q['message']).rstrip('?!., ').strip()
    intro,story,save,password,thanks,scope=policy['replies']
    if re.fullmatch(r'oi|ola|bom dia|boa tarde|boa noite|quem (e (voce|vc|o bigode)|voce e)|qual (e )?(o )?(seu|teu) nome|o que (voce|vc) (faz|sabe fazer|pode fazer)|se apresente|ajuda',re.sub('^(oi|ola)[, !]+','',s)):
        return intro
    if re.search('como (faco para )?(enviar|mandar|publicar) (um |meu )?relato',s):
        return story
    if re.search('como (faco para )?(salvar|favoritar) (uma )?(noticia|publicacao)',s):
        return save
    if re.search('como (recuperar|redefinir)',s) and re.search('senha|acesso',s):
        return password
    if re.fullmatch('obrigad[ao]|valeu|agradeco',s):
        return thanks
    education=re.compile(policy['education'],re.ASCII)
    follow=(any(t['role']=='user' and education.search(normalize(t['text'])) for t in q['history']) and
            re.match('e |mas |tambem|so |agora |mais |quais|por que|onde|quando|qual|como|pode |continue|sim|nao|resuma|explique|mostre|em |para |perto|acima|abaixo|ate |outr',s))
    if (re.fullmatch(r'(quanto (e|da) |calcule |resolva )?[\d\s+*/()=-]+',s) or
        re.search('bolo|receita de|culinaria|futebol|aposta',s) and not re.search('aula|didatic|aluno|pedagog|escolar',s)
        or not education.search(s) and not follow and not q.get('document')):
        return scope
    if (q['area'] in ('salary','jobs','contests') and not q['state'] and not q.get('document') and
        not re.search(r'\b(nacional|brasil|todo o pais|qualquer (estado|lugar)|sem regiao)\b',s)):
        return 'Qual cidade e estado devo consultar? Você também pode pesquisar em todo o Brasil.'


def safe(link):
    try:
        if isinstance(link,str) and len(link)<=2048 and re.fullmatch(r'https://[^\s\\]+',link):
            address=urlsplit(link)
            if address.hostname and address.username is None and (address.port is None or address.port>0):
                return link
    except ValueError:
        pass
    return ''


def positions():
    with zipfile.ZipFile(sys.path[0]) as bundle:
        return {(normalize(name),uf):(math.radians(a),math.radians(b))
                for name,uf,a,b in json.loads(bundle.read('municipios.json'))}


def distance(points,q,d):
    def point(record):
        return points.get((normalize(record.get('city')),record.get('state')))
    here,there=point(q),point(d)
    if here and there:
        a,b=here
        c,e=there
        h=math.sin((a-c)/2)**2+math.cos(a)*math.cos(c)*math.sin((b-e)/2)**2
        return 12742*math.asin(min(1,math.sqrt(h)))


def retrieve(db,q,flags):
    area=q['area']
    jobs=area in ('contests','jobs')
    if not jobs and not flags['content']:
        return []
    msg=normalize(q['message'])
    words=list(dict.fromkeys(re.findall('[a-z0-9]{4,}',msg)))
    keys=[w for w in words if w not in 'como para sobre quero quais tenho voce seus onde esta esse essa mostrar encontre procure professores professor educacao ensino perto oportunidades disponiveis'.split()][:10]
    if not jobs and not keys:
        return []
    discipline=re.search(r'\b(filosofia|historia|geografia|artes|matematica|portugues|ingles|fisica|quimica|biologia|sociologia|pedagogia)\b',msg)
    radius=re.search(r'\b(\d{1,4})\s*(?:km|quilometros?)\b',msg)
    salary=re.search(r'(?:superior(?:es)? a|mais de|acima de|maior(?:es)? que)\s*(?:r\$\s*)?(\d[\d.]*)',msg)
    points=positions() if jobs and q['city'] else {}
    result=[]
    day=today()
    for row in db.execute("""SELECT id,data,kind,updated_at FROM records WHERE status='published'
            AND demo=0 AND kind=? ORDER BY updated_at DESC""",('opportunity' if jobs else 'content',)):
        d=json.loads(row['data'])
        def field(key,length=240):
            return str(d.get(key) or '')[:length]
        category=field('type')
        if category=='Piso salarial' or area=='law' and category!='Legislação':
            continue
        if not (jobs and radius) and q['state'] and field('state') and q['state']!=field('state'):
            continue
        text=normalize(' '.join(field(k,12000) for k in ('title','body','discipline')))
        link=safe(d.get('sourceUrl'))
        extra={}
        if jobs:
            if area=='jobs' and (category!='Seleção privada' or not link or re.search('concurso|processo seletivo publico',normalize(field('title')))):
                continue
            if area=='contests' and category not in ('Concurso público','Processo simplificado'):
                continue
            if discipline and discipline[0] not in text:
                continue
            km=distance(points,q,d)
            if radius and (km is None or km>int(radius[1])):
                continue
            if q['city'] and not radius and not re.search('regiao|proxim|arredores',msg) and normalize(q['city'])!=normalize(field('city')):
                continue
            if salary and (type(d.get('salary')) not in (int,float) or d['salary']<=int(salary[1].replace('.',''))):
                continue
            start,end=field('opens'),field('closes')
            status=field('stage')
            if not status or status=='Automático':
                status='Consultar na fonte' if not end else 'Futuro' if start>day else 'Inscrições abertas' if day<=end else 'Encerrado'
            if area=='jobs' and (status in ('Encerrado','Finalizado','Suspenso') or end and end<day):
                continue
            if re.search('inscricoes abertas|inscricao aberta',msg) and status!='Inscrições abertas':
                continue
            if re.search('encerram|terminam|fecham',msg) and 'esta semana' in msg:
                current=date.fromisoformat(day)
                if not day<=end<=(current+timedelta(days=6-current.weekday())).isoformat():
                    continue
            if re.search('nao exigem experiencia|sem experiencia',msg) and not re.search('nao exige experiencia|nao (?:e )?necessaria experiencia|sem exigencia de experiencia',normalize(field('requirements',12000))):
                continue
            extra=dict(status=status,distanceKm=round(km,1) if km is not None else None,
                       discipline=field('discipline'),salary=d.get('salary'),hours=d.get('hours'),
                       opens=start,closes=end,examDate=field('examDate'),requirements=field('requirements',500),
                       education=field('education'),organization=field('company'),registrationUrl=safe(d.get('registrationUrl')))
        elif not any(k in text for k in keys):
            continue
        result.append(dict(id=row['id'],kind=row['kind'],title=field('title'),type=category,
            summary=field('summary',700) or field('body',700),state=field('state',2),city=field('city',80),
            sourceUrl=link,sourceName=field('sourceName'),updatedAt=row['updated_at'],sourceDate=field('sourceDate',10),**extra))
        if len(result)==6:
            break
    return result


def respond(db,cfg,rules,flags,body,ip,raw,uid):
    q=parse(body,rules)
    policy=rules['agent']
    area=q['area']
    guard(flags['agent'] and flags['ai'] and flags[policy['areas'][area]],403)
    if uid is None:
        from runtime import limit
        guard(not q['history'] and not q.get('document') and not q['focus'],400)
        try:
            limit(db,'guest-agent:'+ip,1,86400000)
        except Failure as error:
            if error.status!=429:
                raise
            raise Failure(401,'Entre na Minha Sala de Aula para continuar a conversa.')
    local=guide(q,policy)
    response=dict(text=local,local=True,model='Bigode',sources=[],searchSuggestions='',records=[],cached=False,
                  generatedAt=datetime.now(timezone.utc).isoformat().replace('+00:00','Z'))
    if local:
        return response
    records=retrieve(db,q,flags)
    response['records']=records
    grounded=area in ('jobs','contests','law','salary') or bool(re.search(
        r'noticia|atual|hoje|edital|vigente|fonte|pesquise|referencia|data|regulamento|legisla|norma|recente|\b(lei|bncc|eca|ldb|mec|20\d\d)\b',normalize(q['message'])))
    prefix=('Pesquise agora em fontes oficiais.' if grounded else 'Oriente sem afirmar fatos atuais ou links.')
    header=prefix+'\n'+policy['prompt'].replace('2001-01-01',today())+'DADOS_JSON='
    while True:
        prompt=header+json.dumps(dict(area=area,region=dict(state=q['state'],city=q['city']),document=q.get('document'),
                                question=q['message'],history=q['history'],publicCatalog=records),ensure_ascii=False)
        if len(prompt)<=24000 or not records:
            break
        records.pop()
    try:
        answer=generate(db,cfg.get('ai',{}),prompt,ip,grounded=grounded)
        meta=answer['grounding']
        links=[dict(title=str(web.get('title') or 'Fonte consultada')[:240],url=safe(web['uri']))
               for chunk in meta.get('groundingChunks',[]) if isinstance(chunk,dict)
               for web in [chunk.get('web')] if isinstance(web,dict) and safe(web.get('uri'))][:12]
        suggestions=meta.get('searchEntryPoint',{}).get('renderedContent','')
        if grounded and (not links or not isinstance(suggestions,str) or not suggestions):
            raise Failure(503,'A pesquisa não retornou referências verificáveis.')
        response.update(text=answer['text'],model=answer['model'],local=False,sources=links,
                        generatedAt=answer['generatedAt'],searchSuggestions=suggestions)
    except Failure as error:
        if error.status<500:
            raise
        response.update(model='Catálogo do portal',text=error.message+(' Confira as referências do catálogo abaixo.' if records else ' Tente novamente mais tarde.'))
    with write(db):
        if uid is not None:
            state=session(db,False,raw,rules,cfg['mfaKey'])
            guard(state['user'] and state['user']['id']==uid,401)
        guard(features(db,rules)==flags,409)
        if records:
            guard(retrieve(db,q,flags)[:len(records)]==records,409)
        if flags['statistics']:
            db.execute("""INSERT INTO statistics_queries VALUES(?,?,?,1)
                ON CONFLICT(month,topic,state) DO UPDATE SET total=total+1""",
                (today()[:7],'search' if area=='guide' else area,q['state'] or 'Não informado'))
            db.execute("DELETE FROM statistics_queries WHERE month<strftime('%Y-%m',?,'start of month','-23 months')",(today(),))
    return response
