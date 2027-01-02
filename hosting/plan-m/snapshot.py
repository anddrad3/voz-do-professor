"""Daily encrypted SQLite snapshot, CLI only. Output matches the original Node reader."""
import base64
import gzip
import hashlib
from zoneinfo import ZoneInfo
import json
import os
from pathlib import Path
import sqlite3
import tempfile
import time
from contextlib import closing
from datetime import datetime, timezone
from cryptography.hazmat.primitives import hashes, serialization as ser
from cryptography.hazmat.primitives.asymmetric.x25519 import X25519PrivateKey, X25519PublicKey
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from cryptography.hazmat.primitives.kdf.hkdf import HKDF
from rehearse import CONTEXT
from runtime import connect
from verify import verify


def seal(data,pem):
    recipient=ser.load_pem_public_key(pem)
    if not isinstance(recipient,X25519PublicKey):
        raise ValueError('Wrong recipient type')
    private=X25519PrivateKey.generate()
    public=private.public_key().public_bytes(ser.Encoding.DER,ser.PublicFormat.SubjectPublicKeyInfo)
    salt,iv=os.urandom(32),os.urandom(12)
    key=HKDF(hashes.SHA256(),32,salt,CONTEXT).derive(private.exchange(recipient))
    encrypted=AESGCM(key).encrypt(iv,gzip.compress(data),CONTEXT)
    fields=dict(ephemeral=public,salt=salt,iv=iv,tag=encrypted[-16:],data=encrypted[:-16])
    return json.dumps(dict(version=1,**{k:base64.b64encode(v).decode() for k,v in fields.items()})).encode()


def snapshot(db,directory,pem):
    latest=directory/'latest.sqlite.gz.enc'
    previous=directory/'previous.sqlite.gz.enc'
    if latest.is_symlink() or previous.is_symlink():
        raise ValueError()
    if latest.exists() and time.time()-latest.stat().st_mtime<86400:
        return False
    with tempfile.TemporaryDirectory(dir=directory) as temp:
        source=Path(temp)/'snapshot.sqlite'
        source.touch(mode=0o600)
        with closing(sqlite3.connect(source)) as out:
            db.backup(out,pages=128)
            out.execute('PRAGMA trusted_schema=OFF')
            verify(out)
        if not 0<source.stat().st_size<=32*1024*1024:
            raise ValueError()
        encrypted=seal(source.read_bytes(),pem)
        source.unlink()
        dest=Path(temp)/'sealed'
        with dest.open('xb') as f:
            f.write(encrypted)
            f.flush()
            os.fsync(f.fileno())
        if dest.read_bytes()!=encrypted:
            raise ValueError()
        if latest.exists():
            # Copy the old envelope first. Keep latest intact until the atomic swap.
            old=Path(temp)/'old'
            old.write_bytes(latest.read_bytes())
            os.replace(old,previous)
        os.replace(dest,latest)
        return True


def expire_phase5(directory, instant):
    # Only the separate one-off envelope, never the daily rotation or earlier phases.
    if instant.astimezone(ZoneInfo('America/Sao_Paulo')).date().isoformat()<'2027-01-30':
        return
    path=directory/'conta-ia-f5-20270102'
    if not path.exists():
        return
    if path.resolve(strict=True)!=path or path.stat().st_mode & 0o077 or path.stat().st_uid!=os.geteuid():
        raise PermissionError()
    envelope=path/'fase5-20270102.sqlite.gz.enc'
    receipt=path/'discard-20270130.sha256'
    if not envelope.exists() and not receipt.exists():
        return
    for item in (receipt,envelope):
        if (item.is_symlink() or not item.is_file() or item.stat().st_nlink!=1
                or item.stat().st_uid!=os.geteuid() or item.stat().st_mode & 0o077):
            raise PermissionError()
    if hashlib.sha256(envelope.read_bytes()).hexdigest()!=receipt.read_text('ascii').strip():
        raise ValueError('Unexpected phase 5 envelope')
    envelope.unlink()
    receipt.unlink()


def daily(root):
    import fcntl
    if (root.stat().st_mode&0o077 or 'public_html' in root.parts or
        (root/'portal.sqlite').is_symlink() or (root/'backup-public.pem').is_symlink()):
        raise PermissionError()
    directory=root/'snapshots'
    directory.mkdir(mode=0o700,exist_ok=True)
    if directory.is_symlink() or directory.stat().st_mode&0o077:
        raise PermissionError()
    with os.fdopen(os.open(directory/'lock',os.O_CREAT|os.O_WRONLY|os.O_NOFOLLOW,0o600),'wb') as lock:
        fcntl.flock(lock,fcntl.LOCK_EX|fcntl.LOCK_NB)
        try:
            expire_phase5(directory,datetime.now(timezone.utc))
        except (OSError,ValueError):
            # Continue ordinary backups, signal the error to the runner afterwards.
            expiry_failed=True
        else:
            expiry_failed=False
        with closing(connect(root/'portal.sqlite')) as db:
            def report(status):
                at=datetime.now(timezone.utc).isoformat(timespec='milliseconds').replace('+00:00','Z')
                db.execute("INSERT OR REPLACE INTO metadata VALUES('encrypted-backup-status',?)",
                           (json.dumps(dict(status=status,at=at,algorithm='X25519 + AES-256-GCM')),))
            try:
                if snapshot(db,directory,(root/'backup-public.pem').read_bytes()):
                    report('ok')
            except Exception:
                report('failed')
                raise
        if expiry_failed:
            raise ValueError('Review phase 5 retention')
