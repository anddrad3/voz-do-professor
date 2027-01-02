"""Exercise daily backups on a disposable fixture. Never read hosting credentials."""
import base64
import fcntl
import gzip
import json
import os
import shutil
import sqlite3
import tempfile
from contextlib import closing
from pathlib import Path

from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric.x25519 import X25519PrivateKey
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from cryptography.hazmat.primitives.kdf.hkdf import HKDF
from rehearse import CONTEXT
from snapshot import daily, expire_phase5
from datetime import datetime, timezone
import hashlib
from verify import verify


def check_daily(fixture):
    with tempfile.TemporaryDirectory() as folder:
        root = Path(folder)
        db = root/'portal.sqlite'
        shutil.copyfile(fixture, db)
        key = X25519PrivateKey.generate()
        pem = key.public_key().public_bytes(serialization.Encoding.PEM,
                                             serialization.PublicFormat.SubjectPublicKeyInfo)
        recipient = root/'backup-public.pem'
        recipient.write_bytes(pem)
        latest = root/'snapshots'/'latest.sqlite.gz.enc'
        previous = latest.with_name('previous.sqlite.gz.enc')
        daily(root)
        first = latest.read_bytes()
        phase=latest.parent/'conta-ia-f5-20270102'
        phase.mkdir(mode=0o700)
        copy=phase/'fase5-20270102.sqlite.gz.enc'
        receipt=phase/'discard-20270130.sha256'
        copy.write_bytes(first)
        receipt.write_text('invalid')
        for file in (copy,receipt):
            file.chmod(0o600)
        deadline=datetime(2027,1,30,3,tzinfo=timezone.utc)
        try:
            expire_phase5(latest.parent,deadline)
        except ValueError:
            pass
        else:
            raise AssertionError('digest mismatch')
        receipt.write_text(hashlib.sha256(first).hexdigest())
        expire_phase5(latest.parent,deadline.replace(hour=2,minute=59))
        assert copy.is_file()
        expire_phase5(latest.parent,deadline)
        expire_phase5(latest.parent,deadline)
        assert not copy.exists() and not receipt.exists() and latest.read_bytes()==first
        with latest.with_name('lock').open('rb') as fd:
            fcntl.flock(fd,fcntl.LOCK_EX)
            try:
                daily(root)
            except BlockingIOError:
                pass
            else:
                raise AssertionError('parallel run')
        daily(root)
        if latest.read_bytes()!=first or previous.exists() or latest.stat().st_mode & 0o077:
            raise AssertionError('duplicate or permissions')
        os.utime(latest,(1,1))
        recipient.write_bytes(b'invalid')
        try:
            daily(root)
        except ValueError:
            pass
        else:
            raise AssertionError('invalid recipient')
        if latest.read_bytes()!=first:
            raise AssertionError('lost last good backup')
        with closing(sqlite3.connect(db, isolation_level=None)) as source:
            status=source.execute("SELECT value FROM metadata WHERE key='encrypted-backup-status'").fetchone()
            if json.loads(status[0])['status']!='failed':
                raise AssertionError('failure not reported')
            source.execute('UPDATE page_views SET total=23')
        recipient.write_bytes(pem)
        daily(root)
        if previous.read_bytes()!=first:
            raise AssertionError('rotation')
        for path, expected in ((previous,2),(latest,23)):
            envelope=json.loads(path.read_bytes())
            data={name:base64.b64decode(value,validate=True) for name,value in envelope.items() if name!='version'}
            pub=serialization.load_der_public_key(data['ephemeral'])
            secret=HKDF(hashes.SHA256(),32,data['salt'],CONTEXT).derive(key.exchange(pub))
            plain=AESGCM(secret).decrypt(data['iv'],data['data']+data['tag'],CONTEXT)
            restored=root/(path.name+'.sqlite')
            restored.write_bytes(gzip.decompress(plain))
            with closing(sqlite3.connect(restored)) as check:
                verify(check)
                if check.execute('SELECT sum(total) FROM page_views').fetchone()[0]!=expected:
                    raise AssertionError('restore mismatch')
        print('OK daily backup, lock, rotation, restore of both generations and counters')
