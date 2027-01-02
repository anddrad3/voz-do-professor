"""Restore encrypted backups only in memory. Never log a row or persist plaintext."""
import hashlib
import sqlite3
import sys
import zlib
from pathlib import Path
from contextlib import closing
from cryptography.hazmat.primitives import serialization as ser

project=Path(__file__).resolve().parents[2]
sys.path[:0]=[str(Path(__file__).resolve().parent),str(project/'tmp/hostgator/vdp-691-793dcb5.zip')]
import phase5 as op
from rehearse import decrypt
from community import moderate

folder=Path.home()/'.codex/private/voz-professor'
base=folder/'conta-ia-f0-20261231/latest.sqlite.gz.enc'
basehash='70058ae2cb1928e5dbead49e8e40f982a18fa9a48d7cbb7e6af449293bc62c40'


def restore(path,digest):
    data=path.read_bytes()
    op.require(hashlib.sha256(data).hexdigest()==digest,'wrong file')
    key=ser.load_pem_private_key((folder/'backup-private.pem').read_bytes(),None)
    raw=key.private_bytes(ser.Encoding.Raw,ser.PrivateFormat.Raw,ser.NoEncryption())
    stream=zlib.decompressobj(31)
    image=bytearray(stream.decompress(decrypt(data,raw),64*1024*1024))
    op.require(stream.eof and not stream.unused_data and image.startswith(b'SQLite format 3\0'),'format')
    # Deserialized databases have no companion WAL. These are complete SQLite snapshots.
    if image[18:20]==b'\x02\x02':
        image[18:20]=b'\x01\x01'
    db=sqlite3.connect(':memory:',isolation_level=None)
    db.deserialize(image)
    db.execute('PRAGMA trusted_schema=OFF')
    db.execute('PRAGMA temp_store=MEMORY')
    op.check_db(db)
    return db


def owner(db):
    return db.execute('SELECT u.id,f.secret FROM admin_users u JOIN admin_factors f ON u.id=f.user_id ORDER BY u.id').fetchall()


class Interruption(Exception):
    pass


def interrupt(db):
    raise Interruption()


def panel(db):
    db.row_factory=sqlite3.Row
    try:
        rows=moderate(db,'GET','community/submissions',{'status':['approved']},{},None,{},None)
        op.require(len(rows)==1 and rows[0].get('anonymous_month') and not rows[0].get('record_id'),'panel')
    finally:
        db.row_factory=None


def verify(path,digest):
    with closing(restore(base,basehash)) as prior, closing(restore(path,digest)) as db:
        op.require(op.identities(prior)==op.identities(db),'cohort differs')
        op.require(owner(prior)==owner(db),'owner differs')
        print('Restored in memory. Integrity, relations, scope and management factor checked.')
        if path==base:
            return
        op.guard(db)
        proof=op.fingerprint(db,True,bytes.fromhex(digest))
        protected=op.fingerprint(db,False)
        for check,expected in [(None,ValueError),(interrupt,Interruption)]:
            try:
                op.transform(db,proof if check else '0'*64,digest,check)
            except expected:
                pass
            else:
                raise RuntimeError('missing rollback')
            op.guard(db)
            op.require(proof==op.fingerprint(db,True,bytes.fromhex(digest)) and protected==op.fingerprint(db,False),'rollback')
        print('Drift rejected and interrupted transaction fully rolled back.')
        op.transform(db,proof,digest,panel)
        op.check_db(db)
        panel(db)
        op.require(owner(prior)==owner(db) and protected==op.fingerprint(db,False),'protected')
        print('Rehearsal complete. Anonymous approval visible, 0 profiles, protected records identical.')
        print('Scope checksum',proof)


if __name__=='__main__':
    verify(Path(sys.argv[1]),sys.argv[2]) if len(sys.argv)==3 else verify(base,basehash)
