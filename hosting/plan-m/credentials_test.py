"""Temporary synthetic identities for exercising both encryption layers on Linux."""
import gzip
import hashlib
import json
import os
from pathlib import Path
import tempfile
from cryptography.hazmat.primitives import serialization as ser
from cryptography.hazmat.primitives.asymmetric.x25519 import X25519PrivateKey
from cryptography.exceptions import InvalidTag
from credentials import ORIGIN,import_config,read_vault,web_config


def check_delivery(mail):
    from email import message_from_bytes,policy
    from unittest.mock import patch
    from mailer import deliver
    with patch('mailer.subprocess.run') as send:
        deliver(mail,'reader@example.invalid','12345678','reset')
        args,kwargs=send.call_args
        assert args==(['/sbin/sendmail','-oi','-f','acesso@vozdoprofessor.com.br','-t'],) and kwargs['check'] is True
        msg=message_from_bytes(kwargs['input'],policy=policy.default)
        assert msg['From'].addresses[0].addr_spec==args[0][3]
        assert msg['From'].addresses[0].display_name=='Voz do Professor'
        assert msg['Return-Path'] is None and 'recuperar sua senha' in msg.get_content()
        try:
            deliver(dict(mail,sender='other@example.invalid'),'reader@example.invalid','12345678','reset')
        except ValueError:
            pass
        else:
            raise AssertionError('unexpected envelope sender')
        assert str(msg['To'])=='reader@example.invalid' and '12345678' in msg.get_content()
        try:
            deliver(mail,'a@example.invalid\nCc: b@example.invalid','12345678','reset')
        except ValueError:
            pass
        else:
            raise AssertionError('invalid address')
        send.assert_called_once()
        assert '15 minutos' in msg.get_content()
        deliver(mail,'reader@example.invalid','98765432','register')
        signup=message_from_bytes(send.call_args[1]['input'],policy=policy.default)
        assert 'confirmar seu cadastro' in signup.get_content() and '10 minutos' in signup.get_content()
        assert '98765432' in signup.get_content() and '98765432' not in signup['Subject']
        deliver(mail,'reader@example.invalid',None,'changed')
        changed=message_from_bytes(send.call_args[1]['input'],policy=policy.default)
        assert 'Senha alterada' in str(changed['Subject']) and '12345678' not in changed.get_content()


def check_cgi(folder):
    root=folder/'runtime'
    app=root/'app-v1'
    vault=folder/'cred-v1'
    root.mkdir(mode=0o700)
    app.mkdir(mode=0o700)
    vault.mkdir(mode=0o700)
    (folder/'vault').rename(vault/'vault')
    for file in ['settings.json','portal.sqlite','schools.sqlite']:
        (app/file).touch(mode=0o600)
    settings=dict(origin=ORIGIN,credentials='cred-v1',active=True,admin=True,mail=True,ai=False)
    def load(**overrides):
        (app/'settings.json').write_text(json.dumps(dict(settings,**overrides)))
        return web_config(app,root)
    for case in [dict(active=False),dict(origin='https://test.invalid'),dict(credentials='../cred-v1'),
                 dict(mail='false'),dict(extra='unsupported')]:
        try:
            load(**case)
        except ValueError:
            continue
        raise AssertionError('config')
    cfg=load()
    assert set(cfg)=={'origin','contact','admin','schools','mfaKey','mail','inboxPath'}
    assert cfg['inboxPath']==root/'moderation-v2'/'secret.env'
    assert len(cfg['mfaKey'])==32 and 'mail' not in load(mail=False) and 'ai' in load(ai=True)
    check_delivery(cfg['mail'])
    from switch_test import exercise as switch_test
    switch_test(app,folder)
    (vault/'vault').rename(folder/'vault')
    print('OK private web configuration, switches and simulated local delivery')


def exercise():
    with tempfile.TemporaryDirectory() as tmp:
        folder=Path(tmp)
        check=folder/'isolated-check'
        check.mkdir(mode=0o700)
        pair=X25519PrivateKey.generate()
        pem=pair.public_key().public_bytes(ser.Encoding.PEM,ser.PublicFormat.SubjectPublicKeyInfo)
        key=check/'one-use.key'
        key.write_bytes(pair.private_bytes(ser.Encoding.Raw,ser.PrivateFormat.Raw,ser.NoEncryption()))
        key.chmod(0o600)
        sample=dict(origin=ORIGIN,version=1,mail='x'*32,mfa='A'*43+'=',backup=pem.decode(),
                    ai=dict(key='y'*32,monthlyBudgetBrl=25,accountingBrlPerUsd=8,budgetUsd=4.5,billingMode='paid'),
                    instagram=dict(token='x'*32,userId='123',mode='unified'))
        raw=json.dumps(sample).encode()
        # seal() compresses its input. The delivery protocol hashes the uncompressed payload first.
        from cryptography.hazmat.primitives import hashes
        from cryptography.hazmat.primitives.kdf.hkdf import HKDF
        from cryptography.hazmat.primitives.ciphers.aead import AESGCM
        from rehearse import CONTEXT
        import base64
        sender=X25519PrivateKey.generate()
        salt,iv=os.urandom(32),os.urandom(12)
        secret=HKDF(hashes.SHA256(),32,salt,CONTEXT).derive(sender.exchange(pair.public_key()))
        plain=hashlib.sha256(raw).digest()+gzip.compress(raw)
        ciphertext=AESGCM(secret).encrypt(iv,plain,CONTEXT)
        parts=dict(ephemeral=sender.public_key().public_bytes(ser.Encoding.DER,ser.PublicFormat.SubjectPublicKeyInfo),
                   iv=iv,salt=salt,tag=ciphertext[-16:],data=ciphertext[:-16])
        file=folder/'input'
        file.write_text(json.dumps(dict(version=1,**{k:base64.b64encode(v).decode() for k,v in parts.items()})))
        import_config(folder,file)
        directory=folder/'vault'
        if key.exists() or read_vault(directory)!=sample:
            raise AssertionError('vault')
        check_cgi(folder)
        encrypted=directory/'credentials.enc'
        encrypted.write_bytes(encrypted.read_bytes()[:-1])
        try:
            read_vault(directory)
        except InvalidTag:
            print('OK temporary fixture, invalid envelope refused')
            return
        raise AssertionError('invalid envelope')
