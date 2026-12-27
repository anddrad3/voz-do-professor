"""The private job runner passes already-cleared images, never its credentials or URLs."""
import base64
import hashlib
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey
import json
import re
import time
from urllib.request import Request, build_opener, HTTPRedirectHandler


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None


def dispatch(origin, key, record, media, sources):
    if not re.fullmatch(r'https://[a-z0-9-]+\.onrender\.com', origin) or not re.fullmatch('[0-9a-f]{64}',key):
        raise ValueError('Configuração do renderizador inválida')
    images = []
    for image in record['reelImages']:
        if image.get('imageCredit') and re.fullmatch(r'[0-9a-f]{40}\.jpg',image.get('image','')):
            file = media/image['image']
        elif image.get('license')=='CC0 1.0' and re.fullmatch(r'[0-9a-f]{64}\.jpg',image.get('file','')):
            file = sources/image['file']
        else:
            raise ValueError('Imagem não autorizada')
        if file.is_symlink() or file.stat().st_size>2250000:
            raise ValueError('Imagem inválida')
        images.append(base64.b64encode(file.read_bytes()).decode())
    if len(images)!=3 or len(set(images))!=3:
        raise ValueError('Três imagens distintas são obrigatórias')
    data = dict(title=record['title'],sourceName=record.get('sourceName') or record.get('source'),
                summary=record.get('summary') or record.get('excerpt') or record.get('body'),images=images)
    body = json.dumps(data,ensure_ascii=False,separators=(',',':')).encode()
    stamp = str(int(time.time()))
    digest = hashlib.sha256(body).hexdigest()
    signer = Ed25519PrivateKey.from_private_bytes(bytes.fromhex(key))
    signature = signer.sign(f'v1:{stamp}:{digest}'.encode()).hex()
    req = Request(origin+'/v1/render',data=body,headers={'Content-Type':'application/json',
        'X-Voz-Time':stamp,'X-Voz-Hash':digest,'X-Voz-Signature':signature})
    with build_opener(NoRedirect()).open(req,timeout=230) as response:
        result=json.loads(response.read(1024))
    if (result.get('digest')!=digest or not re.fullmatch('[a-f0-9]{64}',result['id'])
            or result['expires']<time.time()*1000+240000):
        raise ValueError('Resposta expirada ou inválida')
    return origin+'/media/'+result['id']+'.mp4'
