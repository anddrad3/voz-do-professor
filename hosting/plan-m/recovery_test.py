"""Synthetic password reset checks. No network or real accounts."""
import json
import secrets
import uuid
import base64
import hashlib
from unittest.mock import patch
from accounts import otp, verify_password
from runtime import now, digest
from recovery import ADDRESS_KEY, CODES, FLOW, NOTICE


def saved_material(call,uid,client):
    """Round-trip a synthetic private item using the browser vault format."""
    from moderation import ec,ser,encode,hashes,HKDF,AESGCM
    def decode(value):
        return base64.urlsafe_b64decode(value+'===')

    def public(key):
        return encode(key.public_key().public_bytes(ser.Encoding.DER,ser.PublicFormat.SubjectPublicKeyInfo))

    def phrase_key(salt):
        return hashlib.pbkdf2_hmac('sha256',phrase,salt,600000,32)

    def derive(key,peer,salt):
        shared=key.exchange(ec.ECDH(),ser.load_der_public_key(decode(peer)))
        return HKDF(hashes.SHA256(),32,salt,b'VDP-vault-v1|'+context).derive(shared)

    item=str(uuid.uuid4())
    path='member/vault/'+item
    context=f'member:{uid}:item:{item}'.encode()
    private=ec.generate_private_key(ec.SECP256R1())
    phrase=secrets.token_bytes(32)
    salt,iv=secrets.token_bytes(32),secrets.token_bytes(12)
    raw=private.private_bytes(ser.Encoding.DER,ser.PrivateFormat.PKCS8,ser.NoEncryption())
    backup=AESGCM(phrase_key(salt)).encrypt(iv,raw,public(private).encode())
    call('member/keys','POST',dict(publicKey=public(private),backup=dict(
        version=1,iterations=600000,salt=encode(salt),iv=encode(iv),ciphertext=encode(backup))),client)
    sender=ec.generate_private_key(ec.SECP256R1())
    salt,iv=secrets.token_bytes(32),secrets.token_bytes(12)
    plain=secrets.token_bytes(48)
    data=AESGCM(derive(sender,public(private),salt)).encrypt(iv,plain,context)
    envelope=dict(version=1,algorithm='ECDH-P256-HKDF-SHA256-A256GCM',context=context.decode(),
                  ephemeral=public(sender),salt=encode(salt),iv=encode(iv),ciphertext=encode(data))
    call(path,'PUT',dict(revision=0,envelope=envelope),client)
    saved=json.dumps(dict(view='list',saved=['pub']))
    call('member/space','PUT',dict(payload=saved,revision=1,favorites=['pub']),client)

    def verify(fresh):
        space=call('member/space',client=fresh)[0]
        assert space['payload']==saved and space['revision']==2
        keys=call('member/keys',client=fresh)[0]
        b=keys['backup']
        key=AESGCM(phrase_key(decode(b['salt']))).decrypt(
            decode(b['iv']),decode(b['ciphertext']),keys['publicKey'].encode())
        recovered=ser.load_der_private_key(key,password=None)
        row=call(path,client=fresh)[0]['envelope']
        key=derive(recovered,row['ephemeral'],decode(row['salt']))
        assert AESGCM(key).decrypt(decode(row['iv']),decode(row['ciphertext']),context)==plain
    return verify


def exercise_reset(db,cfg,call,setup,uid,reg,first):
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

    check_material=saved_material(call,uid,first)
    # Advance the synthetic factor clock only. Both clients remain inside the idle limit.
    at=now()+60000
    def sign_in(password,offset,status=200):
        moment=at+offset
        code=otp(setup['secret'],moment//30000)
        with patch('accounts.now',return_value=moment):
            return call('member/login','POST',dict(username=reg['username'],password=password,code=code),expect=status)
    second=sign_in(reg['password'],0)[1]
    assert first!=second
    for device in (first,second):
        assert call('member/space',client=device)[0]['revision']==2
    with patch('mailer.deliver',mail),patch('recovery.time.sleep') as sleep:
        assert reg['email'] not in read(ADDRESS_KEY)
        assert ask('missing-account') and not sent
        ticket=ask(reg['username'])
        assert sleep.call_count==2 and all(0 < c.args[0] <= 1.25 for c in sleep.call_args_list)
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
        valid=otp(setup['secret'],at//30000+1)
        with patch('recovery.now',return_value=at+30000):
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
        for device in (first,second):
            call('member/space',client=device,expect=401)
        sign_in(reg['password'],60000,401)
        active=sign_in(newpass,60000)[1]
        check_material(active)
        assert db.execute('SELECT 1 FROM classroom_saves WHERE member_id=?',(uid,)).fetchone()
        print('OK two sessions revoked, old password rejected, new login, saved item and decrypted vault')
        token=secrets.token_hex(12).upper()
        db.execute('INSERT INTO metadata VALUES(?,?)',(CODES+uid,json.dumps([digest(token)])))
        advance()
        sent.clear()
        # The same legacy account can now request by username.
        ticket=ask(reg['username'])
        assert sent.pop()[0]=='reset'
        for i in range(5):
            verify('email',ticket,'invalid',429 if i==4 else 400)
        verify('email',ticket,'invalid',429)
        locked=json.loads(read(FLOW))
        assert set(locked)=={'stage','expires','tries','ticket'} and locked['stage']=='blocked'
        assert 890000 < locked['expires']-now() <= 900000
        # Test the lock independently of the ordinary request-window limits.
        db.execute('UPDATE member_limits SET until=0 WHERE until<=?',(now()+901000,))
        with patch('recovery.now',return_value=locked['expires']-1):
            assert ask(reg['email']) and not sent
            assert ask(reg['username']) and not sent
            assert json.loads(read(FLOW))==locked
        # A second account has no authenticator, so there is no factor to bypass.
        ticket=ask('caller2')
        code=sent.pop()[1]
        assert verify('email',ticket,code)['stage']=='password'
        # New test window on the disposable database. Check backup codes through the CGI.
        db.execute('UPDATE member_limits SET until=0 WHERE until<=?',(now()+901000,))
        with patch('recovery.now',return_value=locked['expires']):
            ticket=ask(reg['email'])
            assert len(sent)==1
        for expected in (200,400):
            if expected==400:
                ticket=ask(reg['email'])
            factor=verify('email',ticket,sent.pop()[1])
            result=verify('factor',factor['ticket'],token,expected)
            if expected==200:
                assert result['stage']=='password' and json.loads(read(CODES))==[]
            advance()
        print('OK recovery, private contact, one-use, cooldown, expiry, second factor and session revocation')
