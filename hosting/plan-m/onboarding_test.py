"""Disposable CGI integration, no networking or real delivery."""
import secrets
from unittest.mock import patch
from runtime import now
from accounts import otp
from onboarding import DAY,SETUP,DEV,LOSS,get
from recovery import CODES


def exercise_join(db,rules,call,name):
    sent={}
    def deliver(mail,to,value,kind):
        sent[kind]=value
    def post(op,body=None,client=('',''),status=200):
        return call('member/setup/'+op,'POST',body,client,status)
    reg=dict(username=name,email=name+'@example.invalid',password='Aa1!'+secrets.token_hex(12))
    start=dict(username=name,email=reg['email'])
    place=dict(registration='Franca · SP',termsVersion=rules['terms'],termsAccepted=True)
    call('member/register','POST',reg,expect=410)
    with patch('mailer.deliver',deliver):
        _,pending=post('start',start)
        if name=='caller1':
            with patch('onboarding.now',return_value=now()+DAY+10):
                assert post('resume',{},pending)[0]['stage']=='access'
            _,pending=post('start',start)
        post('place',place,pending,400)
        proof=dict(code=sent['register'],password=reg['password'])
        post('email',proof,pending)
        post('email',proof,pending,400)
        post('place',dict(place,termsAccepted=False),pending,400)
        post('place',dict(place,registration='Franca · MG'),pending,400)
        setup=post('place',place,pending)[0]
        assert post('resume',{},pending)[0]==setup
        assert not db.execute('SELECT 1 FROM members WHERE username=?',(name,)).fetchone()
        assert all(setup['secret'] not in v and reg['email'] not in v and reg['password'] not in v
                   for v, in db.execute('SELECT value FROM metadata WHERE key GLOB ?',(SETUP+'*',)))
        at=now()
        with patch('onboarding.now',return_value=at):
            code=otp(setup['secret'],at//30000-1)
            data,client=post('confirm',dict(code=code),pending)
        uid=data['user']['id']
        assert len(data['codes'])==len(set(data['codes']))==len(get(db,CODES+uid))==8
        assert data['codes'][0].replace('-','') not in get(db,CODES+uid)
        post('confirm',dict(code=code),pending,400)
        credentials=dict(username=name,password=reg['password'])
        call('member/login','POST',dict(credentials,code=code),expect=401)
        if name=='caller3':
            db.execute('UPDATE members SET mfa_secret=NULL WHERE id=?',(uid,))
            call('member/space',client=client,expect=401)
            legacy,old=call('member/login','POST',credentials)
            assert legacy['mode']=='legacy' and 'user' not in legacy
            factor,_=post('email',dict(code=sent['factor']),old)
            restored,client=post('confirm',dict(code=otp(factor['secret'],now()//30000)),old)
            assert restored['user']['id']==uid and restored['user']['mfaEnabled']
        if name=='caller2':
            test_paths(db,call,post,credentials,client,uid,sent,setup,data)
            # This user has just changed factors, so establish a fresh session.
            client=call('member/login','POST',dict(credentials,code=data['codes'][0]))[1]
        return client,uid,reg,setup


def test_paths(db,call,post,credentials,client,uid,sent,setup,data):
    def login(code='',status=200,device=''):
        return call('member/login','POST',dict(credentials,code=code,trust=True),(device,''),status)
    def prove():
        _,cookie=post('lost',dict(username=credentials['username']))
        return post('email',dict(code=sent['factor']),cookie),cookie
    at=now()
    with patch('accounts.now',return_value=at):
        _,other=login(otp(setup['secret'],at//30000+1))
    device=other[0].split('; ')[1]
    login(device=device)
    devices=post('devices',{},client)[0]['devices']
    assert len(devices)==1
    post('revoke',dict(id=devices[0]['id']),client)
    login('',401,device)
    backup=data['codes'][0]
    login(backup)
    login(backup,401)
    regenerated=post('codes',dict(password=credentials['password'],code=data['codes'][1]),client)[0]
    login(data['codes'][2],401)
    swap,change=post('swap',dict(password=credentials['password'],code=regenerated['codes'][0]),client)
    assert swap['secret']!=setup['secret']
    combined=(client[0].split(';')[0]+'; '+change[0],client[1])
    post('confirm',dict(code='bad'),combined,400)
    result,_=post('confirm',dict(code=otp(swap['secret'],now()//30000)),combined)
    call('member/space',client=client,expect=401)
    login(regenerated['codes'][1],401)
    assert prove()[0][0]['stage']=='wait'
    cancel=sent['cancel']
    post('cancel',dict(token=cancel))
    assert not get(db,LOSS+uid)
    assert prove()[0][0]['stage']=='wait'
    with patch('onboarding.now',return_value=get(db,LOSS+uid)['ready']-1):
        assert prove()[0][0]['stage']=='wait'
    with patch('onboarding.now',return_value=get(db,LOSS+uid)['ready']+1):
        (new,_),pending=prove()
        assert new['stage']=='factor'
        post('cancel',dict(token=sent['cancel']))
        post('confirm',dict(code=otp(new['secret'],now()//30000)),pending,400)
    db.execute("UPDATE member_limits SET until=0 WHERE until<=?",(now()+3601000,))
    prove()
    future=get(db,LOSS+uid)['ready']+1
    with patch('onboarding.now',return_value=future):
        (new,_),pending=prove()
        result,_=post('confirm',dict(code=otp(new['secret'],future//30000)),pending)
    data.update(result)
    print('OK mandatory MFA, resume, trusted device, single use, renewal, replacement, cancellation and 72h boundary')
