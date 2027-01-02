"""Offline contract tests. No network, production settings, or real accounts."""
import json
import secrets
import os
import tempfile
import uuid
from io import BytesIO
from pathlib import Path
from contextlib import closing
from unittest.mock import patch
from types import SimpleNamespace
from runtime import connect, Failure
from web import dispatch
from onboarding_test import exercise_join


def exercise(bundle):
    cfg=dict(origin='https://isolated.invalid',admin=True,contact='test@example.invalid',
             mfaKey=os.urandom(32),mail=dict(key=secrets.token_hex(32)))
    rules=bundle['rules']
    with tempfile.TemporaryDirectory() as folder:
        file=Path(folder)/'portal.sqlite'
        file.touch()
        with closing(connect(file)) as db:
            db.executescript(bundle['schema'])
            db.execute("INSERT INTO metadata VALUES('site-settings-v2',?)",(json.dumps(dict(features=dict(members=True))),))
            def call(path,method='GET',data=None,client=('', ''),expect=200,origin=cfg['origin'],ip='127.0.0.1'):
                body=json.dumps(data or {}).encode()
                env=dict(REQUEST_METHOD=method,REQUEST_URI='/api/'+path,QUERY_STRING=path.partition('?')[2],HTTPS='on',
                    HTTP_HOST='isolated.invalid',HTTP_ORIGIN=origin,HTTP_COOKIE=client[0],HTTP_X_CSRF_TOKEN=client[1],
                    REMOTE_ADDR=ip,CONTENT_TYPE='application/json',CONTENT_LENGTH=str(len(body)))
                try:
                    status,result,header=dispatch(db,rules,cfg,env,BytesIO(body))
                except Failure as e:
                    if e.status!=expect:
                        raise
                    return None
                if status!=expect:
                    raise AssertionError((path,status,expect))
                if isinstance(header,list):
                    header='; '.join(h.split(';')[0] for h in header)
                elif header:
                    header=header.split(';')[0]
                return result,(header,result.get('csrf','')) if header else None

            # Exercise CGI serialization too. A cookie must never replace the JSON payload.
            from web import main
            for headers in ('first=one',['first=one','second=two']):
                capture=BytesIO()
                with patch('web.configuration',return_value=cfg),patch.dict(os.environ,REQUEST_URI='/api/member/login'), \
                     patch('web.dispatch',return_value=(200,dict(ok=True),headers)), \
                     patch('web.sys.stdout',SimpleNamespace(buffer=capture)):
                    main(rules,Path(folder))
                lines,payload=capture.getvalue().split(b'\r\n\r\n')
                assert json.loads(payload)==dict(ok=True)
                assert lines.count(b'Set-Cookie: ')==(1 if isinstance(headers,str) else 2)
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
            assert stats['listing']['total']==call('catalog/content')[0]['total']==sum(m['value'] for m in stats['listing']['timeline'])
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
            from accounts import otp
            from runtime import now
            def create(name):
                return exercise_join(db,rules,call,name)
            a,uid,reg,setup=create('caller1')
            b,_,_,_=create('caller2')
            credentials=dict(username='caller1',password=reg['password'])
            value=dict(payload='{"view":"list"}',revision=0,favorites=[])
            call('member/space','PUT',value,(a[0],'wrong'),403)
            call('member/space','PUT',value,a)
            call('member/space','PUT',value,a,409)
            if call('member/space',client=b)[0]['payload'] is not None or call('member/space',client=a)[0]['payload']!=value['payload']:
                raise AssertionError('cross-user space')
            ref=str(uuid.uuid4())
            from moderation import ec,ser,encode,hashes,HKDF,AESGCM
            private=ec.generate_private_key(ec.SECP256R1())
            cfg['inboxPath']=Path(folder).resolve()/'secret.env'
            der=private.private_bytes(ser.Encoding.DER,ser.PrivateFormat.PKCS8,ser.NoEncryption())
            cfg['inboxPath'].write_text('VDP_MODERATION_KEY='+encode(der),encoding='ascii')
            cfg['inboxPath'].chmod(0o600)
            db.execute("INSERT INTO metadata VALUES('owner-inbox-key','{}')")
            info=call('member/inbox-key',client=a)[0]
            assert set(info)=={'keyId','publicKey'}
            story=dict(title='Formação docente',body='Relato sintético para homologação.',author='Remover',
                       anonymous=True,consent=True,city='',state='',categories=['Saúde mental'])
            def sealed(person,ref):
                ctx='submission:'+person+':'+ref+':'+info['keyId']
                sender=ec.generate_private_key(ec.SECP256R1())
                salt,iv=os.urandom(32),os.urandom(12)
                shared=sender.exchange(ec.ECDH(),private.public_key())
                secret=HKDF(hashes.SHA256(),32,salt,('VDP-vault-v1|'+ctx).encode()).derive(shared)
                encrypted=AESGCM(secret).encrypt(iv,json.dumps(story).encode(),ctx.encode())
                return dict(keyId=info['keyId'],envelope=dict(version=1,algorithm='ECDH-P256-HKDF-SHA256-A256GCM',
                    ephemeral=encode(sender.public_key().public_bytes(ser.Encoding.DER,ser.PublicFormat.SubjectPublicKeyInfo)),
                    salt=encode(salt),iv=encode(iv),ciphertext=encode(encrypted),context=ctx))
            payload=sealed(uid,ref)
            route='member/submissions/'+ref
            call(route,'POST',payload,b,400)
            call(route,'POST',dict(payload,envelope=dict(payload['envelope'],iv='Z'*16)),a,400)
            call(route,'POST',payload,a,201)
            db.execute("DELETE FROM metadata WHERE key='moderation-v2-id'")
            call('member/inbox-key',client=a,expect=409)
            db.execute("INSERT INTO metadata VALUES('moderation-v2-id',?)",(info['keyId'],))
            call(route+'/withdraw','POST',{},b,404)
            call(route+'/withdraw','POST',{},a)
            call('member/recover','POST',reg,expect=410)
            from recovery_test import exercise_reset
            exercise_reset(db,cfg,call,setup,uid,reg,a)
            call('member/login','POST',dict(credentials,code=''),expect=401)
            call('member/space',client=a,expect=401)
            call('member/logout','POST',{},b)
            call('member/space',client=b,expect=401)
            import base64,hashlib
            owner_secret=base64.b32encode(os.urandom(20)).decode()
            pw,salt=secrets.token_hex(20),secrets.token_hex(32)
            encoded=salt+':'+hashlib.scrypt(pw.encode(),salt=salt.encode(),n=16384,r=8,p=1,dklen=64).hex()
            db.execute("INSERT INTO admin_users VALUES('owner','Gestão',?)",(encoded,))
            db.execute("INSERT INTO admin_factors VALUES('owner',?,-1)",(owner_secret,))
            _,owner=call('admin/auth/login','POST',dict(password=pw,code=otp(owner_secret,now()//30000)))
            c,person,_,_=create('caller3')
            # A legacy link must not alter the member response or authorization.
            db.execute("INSERT INTO metadata VALUES('owner-classroom-id',?)",(person,))
            assert 'owner' not in call('member/space',client=c)[0]
            call('sala/gestao',client=c,expect=404)
            assert not call('admin/auth/session',client=c)[0]['user']
            ref=str(uuid.uuid4())
            routes={
                'GET':['dashboard','profile','settings','changelog','quality','views','automation',
                       'costs','instagram','instagram/profile','discussion','community/inbox-key',
                       'community/members','community/submissions','community/submissions/'+ref],
                'POST':['auth/activity','auth/logout','automation/run','automation/pause',
                        'instagram/profile/refresh','community/members/'+ref+'/remove',
                        'community/submissions/'+ref+'/review'],
                'PUT':['settings','profile','discussion/'+ref,'community/members/'+ref+'/status',
                       'community/inbox-key'],
                'DELETE':['stories/'+ref],
            }
            for kind in rules['schemas']:
                routes['GET'].append('records/'+kind)
                routes['POST'].append('records/'+kind)
                routes['PUT'].append('records/'+kind+'/'+ref)
            for method,paths in routes.items():
                for path in paths:
                    call('admin/'+path,method,{},c,401,ip='192.0.2.10')
            from delivery import serve
            for path in ('media/'+('a'*40)+'.jpg','instagram/sample/image',
                         'instagram/media/avatar/image','instagram/media/123/image'):
                env=dict(REQUEST_METHOD='GET',REQUEST_URI='/api/admin/'+path,HTTPS='on',
                         HTTP_HOST='isolated.invalid',HTTP_COOKIE=c[0])
                try:
                    serve(db,rules,cfg,env,Path(folder))
                except Failure as exc:
                    if exc.status!=401:
                        raise
                else:
                    raise AssertionError('private media')
            call('admin/settings','PUT',{},(owner[0],'wrong'),403)
            def admin(route,method='GET',body=None,expect=200):
                return call('admin/'+route,method,body,owner,expect)
            if admin('dashboard')[0]['views']['total']!=7 or admin('community/members')[0]['protected']!=3:
                raise AssertionError('dashboard')
            if set(call('diagnostics')[0]['instagram'])!={'enabled','mode','configured'}:
                raise AssertionError('public diagnostics')
            for endpoint,job in [('automation/run','daily'),('instagram/profile/refresh','social')]:
                admin(endpoint,'POST',{},503)
                cfg[job]=True
                call('admin/'+endpoint,'POST',{},c,401)
                admin(endpoint,'POST',{'force':True},400)
                for _ in range(2):
                    admin(endpoint,'POST',{},202)
                if db.execute('SELECT count(*) FROM metadata WHERE key=?',('plan-m-request-'+job,)).fetchone()[0]!=1:
                    raise AssertionError('job deduplication')
            for path in ['costs','views','automation','instagram','changelog','records/content','profile']:
                admin(path)
            settings=admin('settings')[0]
            admin('settings','PUT',dict(features=dict(settings['features'],ai=1)),400)
            admin('settings','PUT',dict(features=settings['features']))
            admin('classroom-link',expect=404)
            admin('classroom-link','PUT',dict(username='caller3'),404)
            for invalid in ['<script>', 'contato@example.invalid','www.example.invalid']:
                call('member/comment','POST',dict(body=invalid,record='pub'),c,400)
            msg=dict(body='Participação na sala de aula',record='pub')
            call('member/comment','POST',msg,c,201)
            call('member/comment','POST',msg,c,409)
            comment=admin('discussion')[0]['items'][0]
            admin('discussion/'+comment['id'],'PUT',dict(status='approved'))
            admin('discussion/'+comment['id'],'PUT',dict(status='remove'))
            story=dict(title='Formação docente',body='Relato sintético para homologação.',author='Remover',
                        anonymous=True,consent=True,city='',state='',categories=['Saúde mental'])
            new=str(uuid.uuid4())
            call('member/submissions/'+new,'POST',sealed(person,new),c,201)
            review='community/submissions/'+new
            admin('community/inbox-key',expect=404)
            assert admin(review)[0]==dict(story=dict(story,author=''))
            decision=dict(action='approve',privacyChecked=True,topicsChecked=True)
            for bad in [dict(action='approve'),dict(decision,story=story),dict(decision,topicsChecked=1),
                        dict(decision,privacyChecked=False),dict(decision,topicsChecked=False)]:
                admin(review+'/review','POST',bad,400)
            ref=admin(review+'/review','POST',decision)[0]['recordId']
            admin(review+'/review','POST',decision,409)
            denied=str(uuid.uuid4())
            call('member/submissions/'+denied,'POST',sealed(person,denied),c,201)
            admin('community/submissions/'+denied+'/review','POST',dict(action='reject',note='Teste'))
            events=[json.loads(row[0]) for row in db.execute("SELECT event FROM member_security_events WHERE event LIKE '%moderation-v2%' ORDER BY id")]
            assert events==[['moderation-v2','owner',new,'open'],['moderation-v2','owner',new,'approve'],
                            ['moderation-v2','owner',denied,'reject']]
            if call('record/'+ref)[0]['author'] or admin('records/story')[0][0]['status']!='published':
                raise AssertionError('anonymous story')
            from community import moderate
            def check_visible(expected):
                result=moderate(db,'GET','community/submissions',dict(status=['approved']),{},'owner',rules,cfg['inboxPath'])
                assert next(r for r in result if r['id']==new)['record_id']==expected
                assert next(r for r in call('member/submissions',client=c)[0] if r['id']==new)['record_id']==expected
            check_visible(ref)
            db.execute('UPDATE member_submissions SET record_id=? WHERE id=?',(str(uuid.uuid4()),new))
            check_visible(None)
            db.execute('UPDATE member_submissions SET record_id=? WHERE id=?',(ref,new))
            call('member/submissions/'+new+'/withdraw','POST',{},c)
            call('record/'+ref,expect=404)
            admin('records/'+ref+'/publish','POST',dict(attestation=True),409)
            admin('stories/'+ref,'DELETE',{},400)
            admin('stories/'+ref,'DELETE',dict(confirmation='EXCLUIR'))
            admin('automation/pause','POST',dict(paused=1),400)
            admin('automation/pause','POST',dict(paused=True))
            if not admin('automation')[0]['ai']['paused']:
                raise AssertionError('pause')
            admin('automation/pause','POST',dict(paused=False))
            draft=dict(title='Legislação educacional',type='Legislação')
            call('admin/records/content','POST',draft,c,401)
            for invalid in [dict(sourceUrl='javascript:void(0)'),dict(sourceDate='2025-02-29'),
                            dict(status='published'),dict(hours=0),dict(year=True),dict(image='../x.jpg')]:
                admin('records/content','POST',dict(draft,**invalid),400)
            uid=admin('records/content','POST',draft,201)[0]['id']
            publish='records/'+uid+'/publish'
            check=dict(attestation=True)
            call('record/'+uid,expect=404)
            admin(publish,'POST',check,400)
            draft.update(sourceDate='2026-01-01',sourceName='Teste',sourceUrl='https://example.invalid/test')
            admin('records/content/'+uid,'PUT',draft)
            admin(publish,'POST',check,400)
            draft.update(summary='Resumo de teste')
            admin('records/content/'+uid,'PUT',draft)
            admin(publish,'POST',dict(attestation=1),400)
            first=admin(publish,'POST',check)[0]
            call('record/'+uid)
            admin('records/'+uid+'/archive','POST')
            call('record/'+uid,expect=404)
            if admin(publish,'POST',check)[0]['firstPublishedAt']!=first['firstPublishedAt']:
                raise AssertionError('first publication')
            if db.execute('SELECT count(*) FROM revisions WHERE record_id=?',(uid,)).fetchone()[0]!=6:
                raise AssertionError('audit trail')
            admin('records/story','POST',dict(story,consent=1),400)
            if admin('records/story','POST',story,201)[0]['author']:
                raise AssertionError('anonymity')
            school=dict(title='Escola de teste',network='Municipal')
            admin('records/school','POST',dict(school,lat=-91),400)
            admin('records/school','POST',school,201)
            if len(admin('quality')[0])<2:
                raise AssertionError('quality')
            job=dict(title='Oportunidade de ensino',type='Concurso público',discipline='',level='',education='',
                     requirements='',opens='2026-01-02',closes='2026-01-03')
            admin('records/opportunity','POST',dict(job,closes='2026-01-01'),400)
            admin('records/opportunity','POST',job,201)
            poll=dict(title='Pesquisa de teste',topic='Enquete',purpose='Teste interno',
                      questions=[dict(id='q1',label='Questão',options=['Sim','Não'])])
            admin('records/survey','POST',dict(poll,questions=poll['questions']*2),400)
            admin('records/survey','POST',poll,201)
            print('OK drafts, editorial validation, publication, archive, audit, withdrawal and pause')
            from agent_test import exercise_agent
            exercise_agent(db,rules,cfg,call,admin,c)
            removal='community/members/'+person+'/remove'
            admin(removal,'POST',dict(username='caller3'),409)
            admin('community/members/'+person+'/status','PUT',dict(status='blocked'))
            call('member/space',client=c,expect=401)
            admin(removal,'POST',dict(username='caller1'),409)
            admin(removal,'POST',dict(username='caller3'))
            admin(removal,'POST',dict(username='caller3'),404)
            for table in ('member_sessions','classroom_space','article_comments','member_vault','member_submissions'):
                assert not db.execute('SELECT 1 FROM '+table+' WHERE member_id=?',(person,)).fetchone()
            assert db.execute("SELECT 1 FROM members WHERE username='caller1'").fetchone()
            archived=dict(id=str(uuid.uuid4()),month='2026-12',status='approved')
            db.execute("INSERT INTO metadata VALUES('anonymous-approval-v1',?)",(json.dumps(archived),))
            approved=admin('community/submissions?status=approved')[0]
            preserved=next(r for r in approved if r['id']==archived['id'])
            assert preserved['anonymous_month']=='2026-12' and not preserved['record_id']
            assert 'member_id' not in preserved and 'envelope' not in preserved
            assert not any(r['id']==archived['id'] for r in admin('community/submissions')[0])
            admin('auth/logout','POST')
            admin('dashboard',expect=401)
            print('OK management, isolation, settings, comments, review, anonymity, withdrawal and blocking')
            print('OK HTTP contracts, origins, mail challenge, sessions, CSRF, classroom, conflicts, reports, withdrawal, reset')
