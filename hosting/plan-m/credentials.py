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


def validate(data,require_meta=True):
    require(set(data)=={'version','origin','mfa','mail','ai','instagram','backup'})
    require(data['version']==1 and data['origin']==ORIGIN)
    require(len(base64.b64decode(data['mfa'],validate=True))==32 and len(data['mail'])>=32)
    ai=data['ai']
    require(0<=ai['monthlyBudgetBrl']<=25 and 0<=ai['budgetUsd']<=4.5 and ai['accountingBrlPerUsd']>=8)
    require(len(ai['key'])>20 and ai['billingMode'] in ('free','paid'))
    ig=data['instagram']
    require(re.fullmatch(r'[0-9]{1,40}',ig['userId']) and re.fullmatch(r'[a-zA-Z0-9_.|-]{20,4096}',ig['token']))
    if require_meta:
        require(not ig.get('revoked') and (ig.get('mode')=='unified' or ig.get('expiresAt',0)>time.time()*1000))
    require(isinstance(serialization.load_pem_public_key(data['backup'].encode()),X25519PublicKey))


def owned_parent(path):
    """cPanel upload directory may be traversable. Only encrypted envelopes and code here."""
    require(path.is_dir() and not path.is_symlink() and path.resolve(strict=True)==path)
    require(not path.stat().st_mode & 0o022 and path.stat().st_uid==os.geteuid())


def restricted(path):
    require(not path.is_symlink() and path.resolve(strict=True)==path and not path.stat().st_mode & 0o077)
    require(path.stat().st_uid==os.geteuid())


def read_vault(directory,*,require_meta=True):
    key=directory/'service.key'
    store=directory/'credentials.enc'
    for item in (directory,key,store):
        restricted(item)
    blob=store.read_bytes()
    result=json.loads(AESGCM(key.read_bytes()).decrypt(blob[:12],blob[12:],AAD))
    validate(result,require_meta)
    return result


def release_settings(folder,root):
    require(folder.parent==root and re.fullmatch('app-v[1-9][0-9]*',folder.name))
    path=folder/'settings.json'
    for entry in (root,folder,path,folder/'portal.sqlite',folder/'schools.sqlite'):
        restricted(entry)
    settings=json.loads(path.read_text('utf8'))
    require(set(settings)=={'origin','credentials','active','admin','ai','mail'})
    require(settings['origin']==ORIGIN and settings['active'] is True)
    require(all(type(settings[k]) is bool for k in ('admin','ai','mail')))
    require(re.fullmatch('cred-v[1-9][0-9]*',settings['credentials']))
    owned_parent(root.parent)
    vault=root.parent/settings['credentials']
    restricted(vault)
    return settings,vault/'vault'


def web_config(folder,root):
    """Private release only. No Meta token or backup credentials in the CGI config."""
    settings,directory=release_settings(folder,root)
    private=read_vault(directory,require_meta=False)
    result=dict(origin=ORIGIN,contact='vozdoprofessoroficial@gmail.com',admin=settings['admin'],
                schools=folder/'schools.sqlite',mfaKey=base64.b64decode(private['mfa'],validate=True))
    result['inboxPath']=root/'moderation-v2'/'secret.env'
    for key in ('publisher','daily','social'):
        marker=root/(key+'-active')
        if settings['admin'] and marker.exists():
            restricted(marker)
            result[key]=marker.read_text('ascii').strip()==folder.name
    if settings['ai']:
        result['ai']=private['ai']
    if settings['mail']:
        result['mail']=dict(key=private['mail'],transport='local',sender='acesso@vozdoprofessor.com.br')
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
