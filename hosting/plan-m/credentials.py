"""Private import on the destination only. No CLI to print values or turn on jobs."""
import base64
import json
import os
from pathlib import Path
import re
import tempfile
import time
from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric.x25519 import X25519PublicKey
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from rehearse import open_envelope

ORIGIN='https://vozdoprofessor.com.br'
AAD=b'VDP/plan-m/credentials/v1/vozdoprofessor.com.br'


def require(ok):
    if not ok:
        raise ValueError('Private configuration refused')


def validate(data):
    require(set(data)=={'version','origin','mfa','mail','ai','instagram','backup'})
    require(data['version']==1 and data['origin']==ORIGIN)
    require(len(base64.b64decode(data['mfa'],validate=True))==32 and len(data['mail'])>=32)
    ai=data['ai']
    require(0<=ai['monthlyBudgetBrl']<=25 and 0<=ai['budgetUsd']<=4.5 and ai['accountingBrlPerUsd']>=8)
    require(len(ai['key'])>20 and ai['billingMode'] in ('free','paid'))
    ig=data['instagram']
    require(re.fullmatch(r'[0-9]{1,40}',ig['userId']) and re.fullmatch(r'[a-zA-Z0-9_.|-]{20,4096}',ig['token']))
    require(not ig.get('revoked') and (ig.get('mode')=='unified' or ig.get('expiresAt',0)>time.time()*1000))
    require(isinstance(serialization.load_pem_public_key(data['backup'].encode()),X25519PublicKey))


def restricted(path):
    require(not path.is_symlink() and path.resolve(strict=True)==path and not path.stat().st_mode & 0o077)
    require(path.stat().st_uid==os.geteuid())


def read_vault(directory):
    key=directory/'service.key'
    store=directory/'credentials.enc'
    for item in (directory,key,store):
        restricted(item)
    blob=store.read_bytes()
    result=json.loads(AESGCM(key.read_bytes()).decrypt(blob[:12],blob[12:],AAD))
    validate(result)
    return result


def import_config(folder,delivery):
    restricted(folder)
    temporary=folder/'isolated-check'
    private=temporary/'one-use.key'
    restricted(temporary)
    restricted(private)
    require(delivery.is_file() and not delivery.is_symlink() and delivery.stat().st_size<262144)
    data=open_envelope(delivery.read_bytes(),private.read_bytes())
    require(len(data)<131072)
    parsed=json.loads(data)
    validate(parsed)
    destination=folder/'vault'
    require(not destination.exists() and not destination.is_symlink())
    with tempfile.TemporaryDirectory(dir=folder) as tmp:
        stage=Path(tmp)/'new'
        stage.mkdir(mode=0o700)
        local,nonce=os.urandom(32),os.urandom(12)
        for filename,value in [('service.key',local),('credentials.enc',nonce+AESGCM(local).encrypt(nonce,data,AAD))]:
            with os.fdopen(os.open(stage/filename,os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600),'wb') as out:
                out.write(value)
                out.flush()
                os.fsync(out.fileno())
        require(read_vault(stage)==parsed)
        stage.rename(destination)
    require(read_vault(destination)==parsed)
    private.unlink()
    temporary.rmdir()
    print('OK protected vault, matching import, MFA, mail association, AI limits, Instagram, backup recipient')
    print('Temporary key removed. No traffic, mail or jobs enabled.')


def cli():
    os.umask(0o077)
    root=Path.home().resolve()/'voz-professor-migracao'
    folder=Path.cwd()
    require(folder.parent==root and re.fullmatch('cred-v[1-9][0-9]*',folder.name))
    import_config(folder,root/('vdp-config-'+folder.name[6:].zfill(2)+'.enc'))
