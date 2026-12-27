"""Private CLI only. No Meta, queue, member data or real news."""
import base64
import hashlib
import os
from pathlib import Path
import re
import tempfile
import time
from urllib.error import HTTPError
from urllib.request import Request, build_opener
from cryptography.hazmat.primitives import serialization as ser
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey
from reels import dispatch, NoRedirect


def run(directory, fixtures, args):
    private = directory/'renderer-private'
    private.mkdir(mode=0o700,exist_ok=True)
    file = private/'issuer.key'
    if private.is_symlink() or file.is_symlink():
        raise ValueError()
    if not args and not file.exists():
        secret = Ed25519PrivateKey.generate().private_bytes(
            ser.Encoding.Raw, ser.PrivateFormat.Raw, ser.NoEncryption())
        with os.fdopen(os.open(file, os.O_WRONLY|os.O_EXCL|os.O_CREAT,0o600),'wb') as f:
            f.write(secret)
    if os.name=='posix' and (file.stat().st_mode|private.stat().st_mode)&0o077:
        raise PermissionError()
    key=file.read_bytes()
    if not args:
        pub=Ed25519PrivateKey.from_private_bytes(key).public_key()
        print('PUBLIC',pub.public_bytes(ser.Encoding.Raw,ser.PublicFormat.Raw).hex())
        return
    origin=args[0]
    if not re.fullmatch(r'https://[a-z0-9-]+\.onrender\.com',origin):
        raise ValueError()
    http=build_opener(NoRedirect())
    with http.open(origin+'/health',timeout=100) as response:
        if response.status!=200:
            raise ValueError()
    try:
        http.open(Request(origin+'/v1/render',data=b'{}'),timeout=20)
    except HTTPError as error:
        if error.code!=401:
            raise
    else:
        raise ValueError()
    print('Health OK, unsigned blocked',flush=True)
    with tempfile.TemporaryDirectory() as tmp:
        folder=Path(tmp)
        images=[]
        for encoded in fixtures:
            jpeg=base64.b64decode(encoded)
            name=hashlib.sha256(jpeg).hexdigest()+'.jpg'
            (folder/name).write_bytes(jpeg)
            images.append(dict(file=name,license='CC0 1.0'))
        record=dict(title='Ensaio de integração',summary='Vídeo técnico sem publicação em redes sociais.',
                    sourceName='Voz do Professor',reelImages=images)
        start=time.monotonic()
        url=dispatch(origin,key.hex(),record,folder,folder)
        print('Encoded in',round(time.monotonic()-start,1),'s',flush=True)
        if dispatch(origin,key.hex(),record,folder,folder)!=url:
            raise ValueError('duplicate')
        with http.open(Request(url,headers={'Range':'bytes=0-11'}),timeout=25) as response:
            if response.status!=206 or response.read(12)[4:8]!=b'ftyp':
                raise ValueError('range')
        print('OK dedup, 206 MP4. No publication.')
