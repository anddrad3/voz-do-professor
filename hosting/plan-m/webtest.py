"""Offline contract tests. No network, production settings, or real accounts."""
import json
import secrets
import os
import tempfile
import uuid
from io import BytesIO
from pathlib import Path
from contextlib import closing
from accounts import login
from runtime import connect, Failure
from web import dispatch
from mailer import account


def exercise(bundle):
    cfg=dict(origin='https://isolated.invalid',admin=True,contact='test@example.invalid',
             mfaKey=os.urandom(32),mail=dict(key=secrets.token_hex(32)))
    rules=bundle['rules']
    with tempfile.TemporaryDirectory() as folder:
        file=Path(folder)/'test.sqlite'
        file.touch()
        with closing(connect(file)) as db:
            db.executescript(bundle['schema'])
            db.execute("INSERT INTO metadata VALUES('site-settings-v2',?)",(json.dumps(dict(features=dict(members=True))),))
            def call(path,method='GET',data=None,client=('', ''),expect=200,origin=cfg['origin']):
                body=json.dumps(data or {}).encode()
                env=dict(REQUEST_METHOD=method,REQUEST_URI='/api/'+path,HTTPS='on',
                    HTTP_HOST='isolated.invalid',HTTP_ORIGIN=origin,HTTP_COOKIE=client[0],HTTP_X_CSRF_TOKEN=client[1],
                    REMOTE_ADDR='127.0.0.1',CONTENT_TYPE='application/json',CONTENT_LENGTH=str(len(body)))
                try:
                    status,result,header=dispatch(db,rules,cfg,env,BytesIO(body))
                except Failure as e:
                    if e.status!=expect:
                        raise
                    return None
                if status!=expect:
                    raise AssertionError((path,status,expect))
                return result,(header.split(';')[0],result['csrf']) if header and 'csrf' in result else None

            call('health')
            call('catalog/content')
            from reports import statistics
            from runtime import features, today
            flags=features(db,rules)
            day=today()
            db.execute("INSERT INTO statistics_queries VALUES(?,'news','SP',4)",(day[:7],))
            db.execute("INSERT INTO page_views VALUES(?,'detalhe','pub',7)",(day,))
            db.execute("INSERT INTO records(id,kind,data,status,updated_at,demo) VALUES('pub','content',?,'published',?,0)",
                       (json.dumps(dict(title='Educação',type='Notícia',state='SP')),day))
            db.execute("INSERT INTO instagram_metrics(day,followers,details) VALUES(?,12,?)",
                       (day,json.dumps(dict(posts=[dict(category='Notícia',publishedAt=day+'T17:00:00Z',views=6,secret='hidden')]))))
            stats=call('statistics')[0]
            if (stats['queryTopics'] or len(stats['timeline'])!=12 or stats['total']!=1
                or stats['views']['total']!=7 or stats['impact']['news'][0]['reads']!=7
                or stats['instagram']['growth'] is not None or stats['instagram']['history'][0]['views']!=6
                or 'secret' in stats['instagram']['posts'][0]):
                raise AssertionError('statistics')
            db.execute('UPDATE statistics_queries SET total=5')
            if call('statistics')[0]['queryTopics'][0]['value']!=5:
                raise AssertionError('privacy threshold')
            try:
                statistics(db,rules,flags,{'from':['2020-01'],'to':['2025-09']})
            except Failure as e:
                if e.status!=400:
                    raise
            else:
                raise AssertionError('period')
            print('OK statistics, publications, private fields, privacy threshold, Instagram history')
            call('member/space',expect=401)
            call('member/login','POST',origin='https://other.invalid',expect=403)
            call('admin/auth/activity','POST',expect=401)
            def create(name):
                codes=[]
                password='Aa1!'+secrets.token_hex(10)
                fields=dict(username=name,email=name+'@example.invalid')
                def issue(purpose):
                    account(db,'email-code',dict(fields,purpose=purpose),'local',cfg,rules,
                            lambda mail,email,code,p:codes.append(code))
                    return dict(fields,password=password,mailCode=codes.pop())
                reg=dict(issue('register'),termsVersion=rules['terms'])
                call('member/register','POST',reg,expect=201)
                call('member/register','POST',reg,expect=400)
                data,client=call('member/login','POST',dict(username=name,password=password))
                return client,data['user']['id'],issue
            a,uid,issue=create('caller1')
            b,_,_=create('caller2')
            from accounts import otp
            from runtime import now
            reg=issue('reset')
            call('member/mfa/start','POST',dict(password='invalid'),a,401)
            setup=call('member/mfa/start','POST',dict(password=reg['password']),a)[0]
            code=otp(setup['secret'],now()//30000)
            call('member/mfa/confirm','POST',dict(code=code),b,400)
            old=a
            data,a=call('member/mfa/confirm','POST',dict(code=code),old)
            if not data['user']['mfaEnabled'] or old==a:
                raise AssertionError('factor activation')
            call('member/space',client=old,expect=401)
            credentials=dict(username='caller1',password=reg['password'],code=code)
            call('member/login','POST',credentials,expect=401)
            call('member/mfa/start','POST',dict(password=reg['password']),a,409)
            print('OK member enrollment, rotation, isolation, replay and overwrite blocked')
            value=dict(payload='{"view":"list"}',revision=0,favorites=[])
            call('member/space','PUT',value,(a[0],'wrong'),403)
            call('member/space','PUT',value,a)
            call('member/space','PUT',value,a,409)
            if call('member/space',client=b)[0]['payload'] is not None or call('member/space',client=a)[0]['payload']!=value['payload']:
                raise AssertionError('cross-user space')
            ref=str(uuid.uuid4())
            key=secrets.token_hex(32)
            db.execute("INSERT INTO metadata VALUES('owner-inbox-key',?)",
                       (json.dumps(dict(keyId=key,publicKey='X'*121,backup='private')),))
            if 'backup' in call('member/inbox-key',client=a)[0]:
                raise AssertionError('private field')
            payload=dict(keyId=key,envelope=dict(version=1,algorithm='ECDH-P256-HKDF-SHA256-A256GCM',
                         ephemeral='X'*121,salt='X'*43,iv='X'*16,ciphertext='X'*30,context=f'submission:{uid}:{ref}:{key}'))
            route='member/submissions/'+ref
            call(route,'POST',payload,b,400)
            call(route,'POST',payload,a,201)
            call(route+'/withdraw','POST',{},b,404)
            call(route+'/withdraw','POST',{},a)
            call('member/recover','POST',reg)
            call('member/login','POST',dict(credentials,code=''),expect=401)
            call('member/space',client=a,expect=401)
            call('member/logout','POST',{},b)
            call('member/space',client=b,expect=401)
            print('OK HTTP contracts, origins, mail challenge, sessions, CSRF, classroom, conflicts, reports, withdrawal, reset')
