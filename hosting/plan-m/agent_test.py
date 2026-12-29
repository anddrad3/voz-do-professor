"""No provider calls, real credentials or production records."""
import json
import secrets
from unittest.mock import patch
from urllib.error import HTTPError
from gemini import generate, status
from runtime import Failure, today


def exercise_agent(db,rules,cfg,call,admin,client):
    flags=admin('settings')[0]['features']
    admin('settings','PUT',dict(features=dict(flags,agent=True,ai=True)))
    cfg['ai']=dict(enabled=True,interactiveEnabled=True,billingMode='paid',paidConfirmed=True,
        key=secrets.token_hex(24),model='gemini-3.5-flash-lite',budgetPeriod='monthly',monthlyBudgetBrl=25)
    route='agent/conversation'
    question=dict(area='guide',message='Quem é você?',consent=True,eligible=True,
                  statisticsConsent=True,termsVersion=rules['terms'])
    def ask(expected=200,**parts):
        response=call(route,'POST',dict(question,**parts),client,expected)
        return response[0] if response else {}
    def require(ok):
        if not ok:
            raise AssertionError('AI contract')
    def refusal(code,action):
        try:
            action()
        except Failure as error:
            require(error.status==code)
            return
        raise AssertionError('Expected refusal')
    def transport(config,body):
        require('google_search' in body['tools'][0])
        require('example-secret' not in str(body))
        refusal(429,lambda:generate(db,config,'concorrente','test',True,transport=forbidden))
        grounding=dict(webSearchQueries=['teste'],searchEntryPoint=dict(renderedContent='Teste'),
            groundingChunks=[dict(web=dict(uri='https://example.invalid/',title='Teste'))])
        return dict(candidates=[dict(finishReason='STOP',groundingMetadata=grounding,
                    content=dict(parts=[dict(text='Ensaio de consulta')]))],
                    usageMetadata=dict(promptTokenCount=100,totalTokenCount=120))
    def forbidden(*args):
        raise AssertionError('Unexpected call')
    for kind,title in [('Seleção privada','Vaga de Filosofia'),('Concurso público','Concurso de Filosofia')]:
        doc=dict(type=kind,title=title,discipline='Filosofia',city='Franca',state='SP',salary=5100,
                 closes='2099-01-01',sourceUrl='https://example.invalid/',internal='example-secret')
        db.execute("""INSERT INTO records(id,kind,data,status,updated_at,demo)
            VALUES(?,'opportunity',?,'published',?,0)""",(kind,json.dumps(doc),today()))
    with patch('gemini.request',side_effect=transport) as gateway:
        call(route,'POST',question,expect=401)
        trial='agent/trial'
        call(trial,'POST',question,origin='https://other.invalid',expect=403)
        call(trial,'POST',dict(question,consent=False),expect=400)
        call(trial,'POST',dict(question,history=[dict(role='user',text='teste')]),expect=400)
        require('Bigode' in call(trial,'POST',question)[0]['text'])
        call(trial,'POST',question,expect=401)
        call(trial,'POST',question,client,409)
        call(route,'POST',question,(client[0],'bad'),403)
        ask(400,consent=1)
        ask(400,message='Senha de pessoa@example.invalid')
        require('Bigode' in ask()['text'])
        require('cidade' in ask(area='salary',message='Qual é o piso salarial?')['text'])
        require(ask(message='Quanto é 1+1?')['local'] and not gateway.called)
        data=ask(area='contests',message='Concursos de Filosofia em 100 km acima de R$ 5.000',city='Franca',state='SP')
        require(not data['local'] and len(data['sources'])==1 and len(data['records'])==1)
        require(data['records'][0]['type']=='Concurso público' and data['records'][0]['distanceKm']==0)
        jobs=ask(area='jobs',message='Vagas de Filosofia',city='Franca',state='SP')
        require(len(jobs['records'])==1 and jobs['records'][0]['type']=='Seleção privada')
        require(gateway.call_count==2)
        gateway.return_value={}
        gateway.side_effect=lambda *args: dict(candidates=[dict(finishReason='STOP',content=dict(parts=[dict(text='Sem evidência')]))])
        result=ask(area='news',message='Notícias de educação hoje')
        require(result['local'] and 'Sem evidência' not in result['text'] and gateway.call_count==3)
        config=cfg['ai']
        summary=status(db,config)
        require(summary['spending']['monthly']['costMicrousd']==2*14080+150000)
        for opts in [dict(monthlyBudgetBrl=1),dict(budgetPeriod='cumulative',budgetUsd=0),dict(daily=6)]:
            refusal(429,lambda:generate(db,dict(config,**opts),'teste','test'))
        admin('automation/pause','POST',dict(paused=True))
        refusal(503,lambda:generate(db,config,'teste','test'))
        admin('automation/pause','POST',dict(paused=False))
        require(gateway.call_count==3)
        gateway.side_effect=HTTPError('https://example.invalid',429,'quota',{},None)
        refusal(429,lambda:generate(db,config,'teste','test'))
        refusal(429,lambda:generate(db,config,'teste','test'))
        require(gateway.call_count==4 and status(db,config)['used']==4)
        require(not db.execute("SELECT 1 FROM ai_usage WHERE client='test'").fetchone())
    admin('settings','PUT',dict(features=flags))
    del cfg['ai']
    print('OK agent, auth, local replies, public sources, jobs, radius, concurrent calls, costs and provider pause')
