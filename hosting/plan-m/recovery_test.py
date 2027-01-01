"""Synthetic password reset checks. No network or real accounts."""
import json
import secrets
from unittest.mock import patch
from accounts import otp, verify_password
from runtime import now, digest
from recovery import ADDRESS_KEY, CODES, FLOW, NOTICE, redeem


def exercise_reset(db,cfg,call,setup,uid,reg):
    sent=[]
    def mail(_settings,_address,code,purpose):
        sent.append((purpose,code))

    def ask(identifier,status=202):
        result=call('member/recovery/request','POST',dict(identifier=identifier),expect=status)
        if status==202:
            assert result[0]['message']==NOTICE
            return result[0]['ticket']

    def verify(step,ticket,code,status=200):
        result=call('member/recovery/'+step,'POST',dict(ticket=ticket,code=code),expect=status)
        if status==200:
            return result[0]

    def read(key):
        return db.execute('SELECT value FROM metadata WHERE key=?',(key+uid,)).fetchone()[0]

    def advance():
        db.execute('UPDATE member_limits SET until=0 WHERE until<=?',(now()+61000,))

    with patch('mailer.deliver',mail),patch('recovery.time.sleep'):
        assert reg['email'] not in read(ADDRESS_KEY)
        assert ask('missing-account') and not sent
        ticket=ask(reg['username'])
        code=sent.pop()[1]
        assert reg['email'] not in read(FLOW) and code not in read(FLOW)
        ask(reg['username'],429)
        advance()
        fresh=ask(reg['email'])
        next_code=sent.pop()[1]
        verify('email',ticket,code,400)
        db.execute('UPDATE metadata SET value=json_set(value,?,0) WHERE key=?',('$.expires',FLOW+uid))
        verify('email',fresh,next_code,400)
        advance()
        # Legacy email fingerprint without a reversible address.
        db.execute('DELETE FROM metadata WHERE key=?',(ADDRESS_KEY+uid,))
        fresh=ask(reg['email'])
        code=sent.pop()[1]
        wrong='00000001' if code=='00000000' else '00000000'
        verify('email',fresh,wrong,400)
        factor=verify('email',fresh,code)
        assert factor['stage']=='factor'
        verify('email',fresh,code,400)
        newpass='Aa1!'+secrets.token_hex(12)
        def change(ticket,status):
            return call('member/recovery/password','POST',dict(ticket=ticket,password=newpass),expect=status)
        change(factor['ticket'],400)
        verify('factor',factor['ticket'],'invalid',400)
        valid=otp(setup['secret'],now()//30000+1)
        final=verify('factor',factor['ticket'],valid)
        assert final['stage']=='password'
        verify('factor',factor['ticket'],valid,400)
        assert change(final['ticket'],200)[0]['notified']
        assert sent==[('changed',None)]
        change(final['ticket'],400)
        assert not db.execute('SELECT 1 FROM member_sessions WHERE member_id=?',(uid,)).fetchone()
        row=db.execute('SELECT * FROM members WHERE id=?',(uid,)).fetchone()
        assert row['mfa_secret'] and verify_password(newpass,row['password'])
        assert not verify_password(reg['password'],row['password'])
        assert reg['email'] not in read(ADDRESS_KEY)
        assert db.execute('SELECT 1 FROM classroom_space WHERE member_id=?',(uid,)).fetchone()
        token=secrets.token_hex(12).upper()
        db.execute('INSERT INTO metadata VALUES(?,?)',(CODES+uid,json.dumps([digest(token)])))
        assert redeem(db,uid,token) and not redeem(db,uid,token)
        advance()
        sent.clear()
        # The same legacy account can now request by username.
        ticket=ask(reg['username'])
        assert sent.pop()[0]=='reset'
        for i in range(5):
            verify('email',ticket,'invalid',429 if i==4 else 400)
        verify('email',ticket,'invalid',400)
        # A second account has no authenticator, so there is no factor to bypass.
        ticket=ask('caller2')
        code=sent.pop()[1]
        assert verify('email',ticket,code)['stage']=='password'
        print('OK recovery, private contact, one-use, cooldown, expiry, second factor and session revocation')
