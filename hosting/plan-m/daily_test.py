"""Isolated contract tests. No provider calls, real database or private configuration."""
from contextlib import closing
from datetime import datetime,timedelta
import json
from pathlib import Path
from tempfile import TemporaryDirectory
from zoneinfo import ZoneInfo
from credentials import require
from daily import edition,legislation,photo,select,store
from feeds import candidates,federal
from runtime import digest
from social_sync import scratch


def check(bundle):
    from boards import ifsp
    from feeds import clean
    rules=bundle['rules']
    day='2026-12-28'
    now=datetime(2026,12,28,8,tzinfo=ZoneInfo('America/Sao_Paulo'))
    sources={row['id']:row for row in rules['daily']['sources']}
    notice=('<span class="edital-name">Edital de processo seletivo para professor. Publicado em 28.12.2026.</span>'
            ' <a href="https://drive.google.com/file/d/abc123456789abcdef/view?usp=sharing">PDF</a>')
    valid=candidates(sources['de-franca'],notice,day,rules)
    require(len(valid)==1 and valid[0][1]=='opportunity' and valid[0][2]['sourceDate']==day)
    for unsafe in (notice.replace('28.12','31.11'),notice.replace('28.12','29.12'),
                   notice.replace('google.com','google.com.invalid'),notice.replace('Edital','Resultado')):
        require(not candidates(sources['de-franca'],unsafe,day,rules))
    index=('<table><thead>Inscrições Abertas</thead><tr><td><a href="/editais/123-prof">'
           'Edital de professor substituto</a></td></tr></table>')
    calls=[]
    def detail(address):
        calls.append(address)
        return '<meta name="dcterms.date" content="2026-12-27T15:35-03:00" />'
    def listing(html):
        return list(ifsp(sources['ifsp'],html,detail,clean,lambda seconds: require(seconds==10)))
    require(listing(index)[0]['sourceDate']=='2026-12-27')
    require(not listing(index.replace('/123-prof','/%2Foutside')))
    require(not listing(index.replace('/editais/','https://elsewhere.invalid/')))
    require(calls==['https://concursopublico.ifsp.edu.br/editais/123-prof'])
    clock=lambda:now
    cfg=dict(enabled=True,model='gemini-2.5-flash',billingMode='free',freeConfirmed=True,key='test')
    url='https://agenciabrasil.ebc.com.br/educacao/noticia/test'
    def feed(title,url,extra=''):
        return ('<rss xmlns:dc="http://purl.org/dc/elements/1.1/"><channel><item><title>'+title+
                '</title><link>'+url+'</link><pubDate>Mon, 28 Dec 2026 08:00:00 -0300</pubDate>'+
                extra+'</item></channel></rss>')
    def fetch(address):
        if address==sources['ebc']['url']:
            return feed('Educação em Franca',url,'<dc:creator>Agência Brasil</dc:creator><description>'+
                        'A escola está oferecendo formação para docentes do município. '*7+'</description>')
        if address==sources['ifrs']['url']:
            return feed('Concurso para professor de matemática','https://ifrs.edu.br/test')
        if address==sources['agencia-sp']['url']:
            return feed('Notícias de educação','https://www.agenciasp.sp.gov.br/test')
        if 'ano=2026' in address:
            rows=[dict(id=i,tipo='LEI-n',anoassinatura=2026,normaNome='Lei '+str(i),
                       ementa='Regras para professores',dataassinatura='26/12/2026') for i in range(10)]
            return json.dumps(dict(ListaDocumento=dict(documentos=dict(documento=rows))))
        raise ValueError('missing source')
    def answer(cfg,payload):
        require(payload['generationConfig']['responseMimeType']=='application/json' and 'tools' not in payload)
        items=[dict(id='0',summary='Escolas de Franca oferecem formação. Docentes podem participar.')]
        return dict(candidates=[dict(finishReason='STOP',content=dict(parts=[dict(text=json.dumps(dict(items=items)))]))])
    def check_feed(raw):
        return candidates(sources['ebc'],raw,day,rules)
    require(not check_feed(feed('Escola','https://agenciabrasil.ebc.com.br.example.org/noticia')))
    try:
        check_feed('<!DOCTYPE rss>'+fetch(sources['ebc']['url']))
    except ValueError:
        pass
    else:
        raise ValueError('DTD accepted')
    ebc=check_feed(fetch(sources['ebc']['url']))
    require(len(ebc)==1 and len(ebc[0][2]['excerpt'])>300)
    require(len(candidates(federal(2026),fetch('ano=2026'),day,rules))==10)
    with TemporaryDirectory() as temp:
        def image(address,bound,jpeg=False):
            if jpeg:
                import base64
                return base64.b64decode(bundle['fixtures'][0])
            return '<meta property="og:image" content="https://imagens.ebc.com.br/img"><figcaption class="credito-foto">Teste/Agência Brasil</figcaption>'
        data=dict(sourceUrl=url)
        photo(Path(temp),data,image)
        require((Path(temp)/'media'/data['image']).is_file())
        other=dict(sourceUrl=url)
        photo(Path(temp),other,lambda *args:image(*args).replace('Teste','Reuters'))
        require('image' not in other)
    with closing(scratch(bundle)) as db:
        require(legislation(db,rules,clock,fetch)==6 and legislation(db,rules,clock,fetch) is None)
        require(edition(db,rules,cfg,lambda:now-timedelta(minutes=1),fetch=fetch,transport=answer) is None)
        result=edition(db,rules,cfg,clock,fetch=fetch,transport=answer)
        if result!='partial':
            raise ValueError('daily '+db.execute('SELECT summary FROM ai_daily_runs').fetchone()[0])
        require(db.execute('SELECT count(*) FROM ai_usage').fetchone()[0]==1)
        uid='auto-'+digest('ebc|'+url)[:24]
        value=db.execute('SELECT data FROM records WHERE id=?',(uid,)).fetchone()
        require(value and json.loads(value[0])['aiGenerated'])
        require(db.execute("SELECT count(*) FROM records WHERE kind='opportunity'").fetchone()[0]==1)
        require(edition(db,rules,cfg,clock,fetch=fetch,transport=answer) is None)
        require(edition(db,rules,cfg,lambda:now+timedelta(hours=4),fetch=fetch,transport=answer) is None)
        db.execute("UPDATE records SET status='archived' WHERE id=?",(uid,))
        require(store(db,ebc,'')==0)
        require(edition(db,rules,cfg,lambda:now+timedelta(days=1),fetch=fetch,transport=answer)=='waiting')
        require(db.execute('SELECT count(*) FROM ai_usage').fetchone()[0]==1)
    with closing(scratch(bundle)) as db:
        def fail(*args):
            raise ValueError('transport')
        require(edition(db,rules,cfg,clock,fetch=fetch,transport=fail)=='failed')
        require(db.execute('SELECT count(*) FROM records').fetchone()[0]==0)
        require(edition(db,rules,cfg,clock,fetch=fetch,transport=answer) is None)
        db.execute("INSERT INTO metadata VALUES('plan-m-request-daily','pending')")
        require(edition(db,rules,cfg,lambda:now+timedelta(minutes=14),fetch=fetch,transport=answer) is None)
        require(edition(db,rules,cfg,lambda:now+timedelta(minutes=15),fetch=fetch,transport=answer)=='partial')
        require(json.loads(db.execute('SELECT summary FROM ai_daily_runs').fetchone()[0])['attempts']==2)
    # Editais às 8h. Noticiário ainda vazio às 11h e disponível às 14h.
    with closing(scratch(bundle)) as db:
        def late(address):
            if address==sources['agencia-sp']['url']:
                raise ValueError('indisponível')
            return fetch(address)
        def early(address):
            if address in (sources['ebc']['url'],sources['agencia-sp']['url']):
                raise ValueError('indisponível')
            return fetch(address)
        def run(minutes,reader):
            return edition(db,rules,cfg,lambda:now+timedelta(minutes=minutes),fetch=reader,transport=answer)
        require(run(0,early)=='partial')
        base=json.loads(db.execute('SELECT summary FROM ai_daily_runs').fetchone()[0])
        require(base['news']==0 and base['updated']>0)
        require(run(179,fetch) is None and run(180,early)=='partial')
        require(db.execute('SELECT count(*) FROM ai_usage').fetchone()[0]==0)
        require(run(360,late)=='partial' and run(540,fetch) is None)
        final=json.loads(db.execute('SELECT summary FROM ai_daily_runs').fetchone()[0])
        require(final['attempts']==3 and final['updated']==base['updated']+1 and final['news']==1)
        require(db.execute("SELECT count(*) FROM records WHERE kind='opportunity'").fetchone()[0]==1)
        require(db.execute('SELECT count(*) FROM ai_usage').fetchone()[0]==1)
    from daily import insight
    from reports import statistics
    from runtime import features
    from unittest.mock import patch
    import sqlite3
    with closing(scratch(bundle)) as db,patch('reports.today',return_value=day):
        db.row_factory=sqlite3.Row
        require(edition(db,rules,cfg,clock,fetch=fetch,transport=answer)=='partial')
        def summarize(_,payload):
            text=payload['contents'][0]['parts'][0]['text']
            require('tools' not in payload and 'queryTopics' not in text and 'trafficSources' not in text)
            require('Escolas de Franca' not in text)
            result=dict(summary='O catálogo reúne publicações sobre educação das fontes integradas.')
            return dict(candidates=[dict(finishReason='STOP',content=dict(parts=[dict(text=json.dumps(result))]))])
        require(insight(db,rules,cfg,clock,summarize))
        db.execute("INSERT INTO traffic_monthly(month,source,total) VALUES('2026-12','Instagram',10)")
        require(statistics(db,rules,features(db,rules),{})['insight']['schemaVersion']==3)
        require(not insight(db,rules,cfg,clock,summarize))
        db.execute("UPDATE records SET status='archived' WHERE kind='opportunity'")
        require(not statistics(db,rules,features(db,rules),{})['insight'])
        require(not insight(db,rules,cfg,clock,summarize))
        require(db.execute('SELECT count(*) FROM ai_usage').fetchone()[0]==2)
    print('OK daily edition, aggregate-only report, federal laws, sources, credited photos, AI failure, recovery and deduplication')
