// Round-trip an isolated database with temporary keys, without opening production.
import { generateKeyPairSync } from 'node:crypto';
import { gunzipSync } from 'node:zlib';
import { spawnSync } from 'node:child_process';
import { decryptBackup } from '../../server/modules/backup-crypto.js';
const { privateKey, publicKey } = generateKeyPairSync('x25519');
const pk = publicKey.export({ type: 'spki', format: 'pem' });
const script = String.raw`
import json, tempfile, sqlite3, sys, zipfile, os
from pathlib import Path
sys.path.insert(0,'tmp/hostgator/portal-check.zip')
from snapshot import snapshot
with zipfile.ZipFile(sys.path[0]) as z:
    schema=json.loads(z.read('contracts.json'))['schema']
db=sqlite3.connect(':memory:',isolation_level=None)
db.executescript(schema)
db.execute("INSERT INTO admin_users VALUES('fake','fake','unused')")
db.execute("INSERT INTO admin_factors VALUES('fake','unused',-1)")
key=sys.stdin.buffer.read()
with tempfile.TemporaryDirectory() as tmp:
    folder=Path(tmp)
    latest=folder/'latest.sqlite.gz.enc'
    if not snapshot(db,folder,key) or snapshot(db,folder,key):
        raise ValueError()
    first=latest.read_bytes()
    os.utime(latest,(1,1))
    try:
        snapshot(db,folder,b'invalid')
    except ValueError:
        pass
    else:
        raise ValueError()
    if first!=latest.read_bytes():
        raise ValueError()
    db.execute("INSERT INTO metadata VALUES('restore-check','second-generation')")
    if not snapshot(db,folder,key) or (folder/'previous.sqlite.gz.enc').read_bytes()!=first:
        raise ValueError()
    sys.stdout.buffer.write(latest.read_bytes())
db.close()
`;
const check = spawnSync('python', ['-c', script], { input: pk, windowsHide: true });
if (check.status !== 0) throw Error('Falha na criação ou na rotação.');
const raw = gunzipSync(
  decryptBackup(check.stdout, privateKey.export({ type: 'pkcs8', format: 'pem' })),
);
const verify = spawnSync(
  'python',
  [
    '-I',
    '-c',
    `
import sys,sqlite3
db=sqlite3.connect(':memory:')
db.deserialize(sys.stdin.buffer.read())
if db.execute('PRAGMA integrity_check').fetchone()[0]!='ok' or db.execute("SELECT value FROM metadata WHERE key='restore-check'").fetchone()[0]!='second-generation':
    raise ValueError()
`,
  ],
  { input: raw, windowsHide: true },
);
if (verify.status !== 0) throw Error('Cópia não restaurada.');
console.log(
  'OK Python → Node → SQLite, rotação, falha preserva anterior, segunda geração restaurada.',
);
