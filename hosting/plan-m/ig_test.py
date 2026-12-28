"""Synthetic publisher, no actual posts, credentials or network."""
from contextlib import closing
from datetime import datetime,timedelta
import json
import sqlite3
from zoneinfo import ZoneInfo
from credentials import require
from ig_queue import control,enqueue,caption
from ig_send import deliver
from runtime import Failure,write
from social_sync import scratch


class Mock:
    def __init__(self,fail):
        self.calls=[]
        self.fail=fail

    def post(self,action,fields):
        self.calls.append(action)
        if self.fail==action:
            raise TimeoutError()
        return '123' if action=='media' else '456'

    def ready(self):
        return True

    def status(self,container):
        return 'FINISHED'

    def link(self,media):
        return 'https://www.instagram.com/p/demo/'


def check(bundle):
    rules=bundle['rules']
    for fail in ('media','media_publish',None):
        with closing(scratch(bundle)) as db:
            db.row_factory=sqlite3.Row
            data=dict(type='Notícia',title='Notícia de educação',automatic=True,body='Texto de teste.',
                      sourceName='Senado',image='a'*40+'.jpg',imageCredit='Crédito de teste')
            def insert(ref,path):
                row=dict(data,sourceUrl='https://www12.senado.leg.br/'+path)
                db.execute("INSERT INTO records(id,kind,data,status,updated_at) VALUES(?,'content',?,'published','2026-12-25')",
                           (ref,json.dumps(row)))
            def manage(path,body):
                return control(db,'POST','instagram/'+path,body,dict(publisher=True),rules)
            activate=dict(mode='api',confirmation='SOMENTE NOVAS PUBLICACOES')
            with write(db):
                insert('old','old?utm_source=test')
                manage('activate',activate)
                insert('duplicate','old')
                insert('new','new')
                insert('copy','new#copy')
                require(enqueue(db,rules)==1 and enqueue(db,rules)==0)
                manage('pause',{})
                manage('activate',activate)
                require(enqueue(db,rules)==0)
            db.execute("INSERT INTO ai_daily_runs VALUES('2026-12-28','2026-12-28',NULL,'completed','{}')")
            now=datetime(2026,12,28,12,tzinfo=ZoneInfo('America/Sao_Paulo'))
            api=Mock(fail)
            def load():
                return dict(db.execute('SELECT * FROM instagram_queue').fetchone())
            text=caption(json.loads(load()['payload']))
            require('vozdoprofessor.com.br/' in text and '#/detalhe/new' in text)
            db.execute("UPDATE instagram_queue SET status='scheduled',asset=?,caption=?",('b'*64+'.jpg',text))
            deliver(db,rules,load(),lambda:now-timedelta(hours=3),api,None)
            require(not api.calls)
            deliver(db,rules,load(),lambda:now,api,None)
            expected=['media'] if fail=='media' else ['media','media_publish']
            require(api.calls==expected and load()['status']==('uncertain' if fail else 'published'))
            deliver(db,rules,load(),lambda:now+timedelta(hours=2),api,None)
            require(api.calls==expected)
            try:
                manage(load()['id']+'/retry',dict(confirmation='REVISADO'))
            except Failure as error:
                require(error.status==409)
            else:
                raise ValueError('unsafe retry')
    print('OK Instagram history, pause, window, duplicate sources, ambiguous POSTs and retry refusal')
