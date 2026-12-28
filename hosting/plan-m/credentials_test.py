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
from credentials import ORIGIN,import_config,read_vault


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
        encrypted=directory/'credentials.enc'
        encrypted.write_bytes(encrypted.read_bytes()[:-1])
        try:
            read_vault(directory)
        except InvalidTag:
            print('OK temporary fixture, invalid envelope refused')
            return
        raise AssertionError('invalid envelope')
