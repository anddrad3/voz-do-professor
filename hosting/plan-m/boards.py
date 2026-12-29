"""Extract dated public notice metadata only. Never follow document or user-provided links."""
import re
from datetime import datetime
from time import sleep
from urllib.parse import unquote
from catalog import plain

IFSP='https://concursopublico.ifsp.edu.br'
FRANCA='https://www.educacao.sp.gov.br/urefranca/editais%20ure/editais'


def opportunity(source,title,url,stamp,kind):
    return dict(title=title[:240],body=title[:240],type=kind,country='BR',state='SP',
                sourceName=source['name'],company=source['name'],sourceUrl=url,sourceDate=stamp,
                requirements='Confira prazos, retificações e requisitos no edital. Inscrições não verificadas.',
                discipline='Consultar no edital',level='Consultar no edital',education='Consultar no edital',
                attribution='Título, data e link do aviso público. Confira o documento na instituição.',
                tags=['Seleção','Educação','Franca e região' if source['board']=='franca' else 'IFSP'])


def franca(source,raw,clean):
    if source['url']!=FRANCA or 'edital-name' not in raw:
        raise ValueError('listing unavailable')
    for m in re.finditer(r'<span\s+class="edital-name">([^<]{1,640})</span>\s*<a\s+href="([^"]{1,240})"',raw,re.I):
        text=clean(m[1])
        match=re.fullmatch(r'(.+?)\.?\s+Publicado em (\d\d\.\d\d\.\d{4})\.?',text,re.I)
        file=re.fullmatch(r'https://drive\.google\.com/file/d/([A-Za-z0-9_-]{15,100})/view(?:\?usp=sharing)?',m[2])
        if not match or not file:
            continue
        title=match[1].strip()
        words=plain(title)
        if not re.search(r'\b(?:processo seletivo|selecao|concurso publico)\b',words):
            continue
        if not re.search('diretor|professor|pedagog|docente|supervisor educacional',words):
            continue
        if re.search('resultado|retific|classific|homologa|convoca|cancel|suspens|inscritos|deferid|recurso|cpf|@|[0-9]{9}',words):
            continue
        try:
            day=datetime.strptime(match[2],'%d.%m.%Y').date().isoformat()
        except ValueError:
            continue
        yield opportunity(source,title,'https://drive.google.com/file/d/'+file[1]+'/view',day,
                          'Concurso público' if 'concurso publico' in words else 'Processo simplificado')


def ifsp(source,raw,fetch,clean,wait=sleep):
    if source['url']!=IFSP+'/':
        raise ValueError('unknown host')
    boards=0
    links={}
    for table in re.findall(r'<table\b[^>]*>(.*?)</table>',raw,re.S|re.I):
        head=re.search(r'<thead\b[^>]*>(.*?)</thead>',table,re.S|re.I)
        if not head or plain(clean(head[1])) not in ('novos concursos','inscricoes abertas'):
            continue
        boards+=1
        for path,label in re.findall(r'<a\s+href="(/editais/[A-Za-z0-9%_-]{1,225})"[^>]*>([^<]{5,360})</a>',table,re.I):
            title=clean(label)
            if (not re.fullmatch(r'[\w -]+',unquote(path[9:])) or
                    not re.search(r'professor|docente|pedagog|magisterio|educacional',plain(title))):
                continue
            links[IFSP+path]=title
    if not boards:
        raise ValueError('listing unavailable')
    found=False
    for url,title in list(links.items())[:3]:
        wait(10)  # IFSP crawl delay, including the first detail after the index
        try:
            detail=fetch(url)
            stamp=re.search(r'<meta\s+name="dcterms\.date"\s+content="([^"]{10,40})"',detail,re.I)
            day=datetime.fromisoformat(stamp[1].replace('Z','+00:00')).date().isoformat()
        except (ValueError,TypeError,OSError,LookupError):
            continue
        found=True
        kind='Processo simplificado' if re.search('substitut|temporari|processo seletivo|visitante',plain(title)) else 'Concurso público'
        yield opportunity(source,title,url,day,kind)
    if links and not found:
        raise ValueError('missing publication dates')
