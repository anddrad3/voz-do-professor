"""One-use recipient for an isolated rehearsal. No keys or database in webroot."""
import base64
import hashlib
import json
import os
from pathlib import Path
import sqlite3
import tempfile
import zipfile
import zlib
from cryptography.hazmat.primitives import hashes, serialization as ser
from cryptography.hazmat.primitives.asymmetric.x25519 import X25519PrivateKey, X25519PublicKey
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from cryptography.hazmat.primitives.kdf.hkdf import HKDF
from catalog import catalog
from runtime import features
from verify import verify

CONTEXT = b'VozDoProfessor/backup/v1/X25519-HKDF-SHA256-AES-256-GCM'


def create(folder):
    folder.mkdir(mode=0o700)
    pair = X25519PrivateKey.generate()
    with (folder/'one-use.key').open('xb') as file:
        file.write(pair.private_bytes(ser.Encoding.Raw,ser.PrivateFormat.Raw,ser.NoEncryption()))
    public = pair.public_key().public_bytes(ser.Encoding.Raw,ser.PublicFormat.Raw)
    print('Destination public',public.hex())
    print('Check',hashlib.sha256(public).hexdigest()[:16])


def decrypt(payload, private):
    if len(payload)>48*1024*1024:
        raise ValueError()
    obj = json.loads(payload)
    def read(field):
        return base64.b64decode(obj[field],validate=True)
    pub = ser.load_der_public_key(read('ephemeral'))
    if obj['version']!=1 or not isinstance(pub,X25519PublicKey) or len(read('tag'))!=16:
        raise ValueError()
    shared = X25519PrivateKey.from_private_bytes(private).exchange(pub)
    key = HKDF(hashes.SHA256(),32,read('salt'),CONTEXT).derive(shared)
    return AESGCM(key).decrypt(read('iv'),read('data')+read('tag'),CONTEXT)


def open_envelope(payload, private):
    blob = decrypt(payload, private)
    unzip = zlib.decompressobj(31)
    data = unzip.decompress(blob[32:],64*1024*1024)
    if not unzip.eof or unzip.unused_data or hashlib.sha256(data).digest()!=blob[:32]:
        raise ValueError()
    return data


def rehearse(folder, path, rules):
    if folder.is_symlink() or (folder.stat().st_mode & 0o077):
        raise ValueError()
    private = folder/'one-use.key'
    data = open_envelope(path.read_bytes(), private.read_bytes())
    private.unlink()
    with tempfile.TemporaryDirectory(dir=folder) as location:
        test = Path(location)/'check.sqlite'
        with test.open('xb') as file:
            file.write(data)
        if test.read_bytes()!=data:
            raise ValueError()
        db = sqlite3.connect(test.resolve().as_uri()+'?mode=ro&immutable=1',uri=True)
        try:
            tables = verify(db)
            print('SQLite OK, identical bytes, integrity, FK, MFA and',len(tables),'tables')
            db.row_factory = sqlite3.Row
            flags = features(db,rules)
            page = catalog(db,{},flags,rules['news'])
            if not page['items']:
                raise ValueError()
            print('OK public catalog, ordered pages and view totals')
        finally:
            db.close()
    folder.rmdir()
    print('OK temporary key and plaintext removed')
