"""Fetch only editorial sources exported from the production Node project."""
from concurrent.futures import ThreadPoolExecutor
from datetime import date, datetime, timezone
from email.utils import parsedate_to_datetime
from html import unescape
import json
import re
from urllib.parse import urlsplit
from urllib.request import Request, build_opener
from xml.etree import ElementTree
from catalog import plain
from editorial import parse
from reels import NoRedirect
from runtime import Failure, today

EDUCATION = r'educa|escola|professor|docente|ensino|pedagog|estudant|magister|univers|vestibular'
LAWS = r'\b(?:educacao|educaciona\w*|escolar\w*|escolas?|ensino|professor\w*|docente\w*|magisterio|universitari\w*|universidades?|alfabetiza\w*|fundeb|curricular\w*|pedagog\w*|estudant\w*|ldb|estudantes?)\b'


def get(url, bound=2097152, jpeg=False):
    req=Request(url,headers={'User-Agent':'VozDoProfessor/6 (+https://vozdoprofessor.com.br/)',
                'Accept':'image/jpeg' if jpeg else 'application/json,application/rss+xml,application/xml,text/html'})
    with build_opener(NoRedirect()).open(req,timeout=12) as res:
        if res.status!=200 or (jpeg and res.headers.get_content_type()!='image/jpeg'):
            raise ValueError('response')
        body=res.read(bound+1)
        if len(body)>bound:
            raise ValueError('size')
        return body if jpeg else body.decode('utf-8-sig')


def allowed(url,hosts):
    try:
        u=urlsplit(url)
        return u.scheme=='https' and u.hostname in hosts and u.username is None and u.port in (None,443) and not re.search(r'[\s\\\x00-\x1f]',url)
    except ValueError:
        return False


def clean(text):
    text=re.sub(r'<(script|style)\b[^>]*>.*?</\1>', ' ', str(text or ''), flags=re.I|re.S)
    return ' '.join(unescape(re.sub(r'<[^>]+>', ' ',text)).split())


def stamp(raw):
    try:
        dt=datetime.fromisoformat(raw.replace('Z','+00:00')) if raw[:4].isdigit() else parsedate_to_datetime(raw)
        return dt.astimezone(timezone.utc).date().isoformat() if dt.tzinfo else dt.date().isoformat()
    except (ValueError,TypeError,OverflowError):
        return ''


def federal(year):
    return dict(id='senado-federal',year=year,name='Senado Federal · Legislação Federal',
                url='https://legis.senado.leg.br/dadosabertos/legislacao/lista?tipo=LEI&ano='+str(year))


def laws(source,raw):
    federal_source=source['id']=='senado-federal'
    obj=json.loads(raw)
    rows=obj['ListaDocumento']['documentos']['documento'] if federal_source else obj['results']
    if not isinstance(rows,list):
        raise ValueError('format')
    for row in rows:
        if not isinstance(row,dict) or not re.fullmatch('[0-9]{1,12}',str(row.get('id'))):
            continue
        text=clean(row.get('ementa'))
        if not text:
            continue
        data=dict(type='Legislação',body=text[:12000],country='BR',sourceName=source['name'],
                  attribution='Ementa oficial. Consulte o texto atualizado e a vigência na origem.')
        if federal_source:
            if (row.get('tipo')!='LEI-n' or str(row.get('anoassinatura'))!=str(source['year'])
                    or not row.get('normaNome') or not re.search(LAWS,plain(text))):
                continue
            title=clean(row['normaNome'])+' · '+text
            data.update(title=title if len(title)<=238 else title[:235].rsplit(' ',1)[0]+'…',
                        sourceUrl='https://legis.senado.leg.br/norma/'+str(row['id']),
                        sourceDate='-'.join(str(row.get('dataassinatura')).split('/')[::-1]),
                        scope='Nacional',summary=text,tags=['Educação','Lei federal'])
        elif re.search(EDUCATION+'|crianca|adolescente|curricul',plain(text+' '+str(row.get('indexacao')))):
            data.update(title=clean(row.get('__str__') or 'Norma '+str(row.get('numero'))+'/'+str(row.get('ano')))[:240],
                        sourceName='Assembleia Legislativa do Acre',state='AC',scope='Estadual',
                        sourceDate=str(row.get('data_publicacao') or row.get('data') or '')[:10],
                        sourceUrl='https://sapl.al.ac.leg.br/norma/'+str(row['id']),tags=['Legislação','Educação','AC'])
        else:
            continue
        yield data


def rss(source,raw,cities):
    if re.search(r'<!DOCTYPE|<!ENTITY|\x00',raw,re.I):
        raise ValueError('unsafe feed')
    items=ElementTree.fromstring(raw).findall('./channel/item')
    if not items:
        raise ValueError('missing feed')
    ref=source['id']
    host=urlsplit(source['url']).hostname
    for item in items[:150]:
        title=clean(item.findtext('title'))
        url=(item.findtext('link') or item.findtext('guid') or '').strip()
        if not allowed(url,{host,source.get('host',host)}):
            continue
        words=plain(title)
        data=dict(title=title[:240],country='BR',sourceName=source['name'],sourceUrl=url,
                  sourceDate=stamp(item.findtext('pubDate') or ''),tags=['Educação'],
                  attribution='Título e link do comunicado público. Leia a íntegra na fonte.')
        if ref in ('ifsp','ifrs'):
            if not re.search('concurso|processo seletivo|selecao',words) or not re.search('professor|docente|magisterio|educacao|pedagog|tecnico administra',words):
                continue
            data.update(type='Processo simplificado' if re.search('substitut|temporari|processo seletivo',words) else 'Concurso público',
                        company=source['name'],state='SP' if ref=='ifsp' else 'RS',body=title[:240],
                        requirements='Confira requisitos e condições no edital oficial.',
                        discipline='Consultar no edital',level='Consultar no edital',education='Consultar no edital',
                        tags=['Concurso','Educação'])
        else:
            categories=' '.join(clean(x.text) for x in item.findall('category'))
            if ref!='ebc' and not source.get('regional') and not re.search(EDUCATION,words+' '+plain(categories)):
                continue
            city=next((c for c in cities if ' '+plain(c)+' ' in ' '+words+' '),'')
            region=source.get('regional') or city
            state='SP' if region or ref=='agencia-sp' else ''
            data.update(type='Notícia',city=city,state=state,editorialPriority=0 if region else 1 if state else 2,
                        locationBasis='Município citado no título.' if city else 'Origem da fonte. Município do fato não confirmado.')
            if ref=='ebc':
                creator=clean(item.findtext('{http://purl.org/dc/elements/1.1/}creator'))
                desc=item.findtext('description') or ''
                if re.search(r'agencia brasil|\bebc\b',plain(creator)) and not re.search(r'reuters|\bafp\b|associated press|direitos reservados',desc,re.I):
                    parts=(clean(x) for x in re.split(r'</p\s*>',desc,flags=re.I))
                    first=next((x for x in parts if len(x)>60 and not plain(x).startswith('noticias relacionadas')),'')
                    if first:
                        data.update(excerpt=first[:1500],excerptCredit=creator[:240])
                for regex,category in [(r'piso (salarial|do magisterio)|piso.*professor','Piso salarial'),
                                       ('plano de carreira|progressao.*docente','Plano de carreira'),
                                       (r'conselho.*educacao|\bcne\b','Conselho de educação'),
                                       (r'\b(lei|decreto|resolucao|portaria)\b','Legislação')]:
                    if re.search(regex,words):
                        data['type']=category
                        break
        yield data


def british(source,raw):
    for item in json.loads(raw)['results']:
        url='https://www.gov.uk'+str(item.get('link',''))
        if allowed(url,{'www.gov.uk'}):
            yield dict(title=clean(item.get('title'))[:240],type='Notícia',sourceUrl=url,
                       sourceDate=stamp(item.get('public_timestamp') or ''),country='GB',editorialPriority=3,
                       sourceName=source['name'],attribution='GOV.UK / Department for Education. Open Government Licence v3.0.')


def candidates(source,raw,day,rules,fetch=get):
    import boards
    ref=source['id']
    kind='opportunity' if ref in ('ifsp','ifrs') or source.get('board') else 'content'
    if source.get('board')=='franca':
        rows=boards.franca(source,raw,clean)
    elif source.get('board')=='ifsp':
        rows=boards.ifsp(source,raw,fetch,clean)
    elif ref in ('legis-ac','senado-federal'):
        rows=laws(source,raw)
    elif ref=='govuk':
        rows=british(source,raw)
    else:
        rows=rss(source,raw,rules['daily']['cities'])
    out=[]
    for data in rows:
        try:
            age=(date.fromisoformat(day)-date.fromisoformat(data['sourceDate'])).days
            if age<0 or (ref not in ('legis-ac','senado-federal') and age>(45 if kind=='opportunity' else 30)):
                continue
            data['automatic']=True
            if kind=='content':
                data['checkedAt']=day
            validated=parse(kind,data,rules['schemas'])
            out.append((ref,kind,validated))
        except (Failure,ValueError):
            continue
        if len(out)>=40 and ref!='senado-federal':
            break
    return sorted(out,key=lambda x:x[2]['sourceDate'],reverse=True)


def collect(sources,day,rules,fetch=get):
    def read(src):
        try:
            return candidates(src,fetch(src['url']),day,rules,fetch)
        except Exception:
            return None
    with ThreadPoolExecutor(max_workers=3) as pool:
        return list(zip(sources,pool.map(read,sources)))


def check_sources(rules):
    day=today()
    year=int(day[:4])
    for src,rows in collect(rules['daily']['sources']+[federal(year),federal(year-1)],day,rules):
        print(src['id'],src.get('year',''),'unavailable' if rows is None else len(rows))
