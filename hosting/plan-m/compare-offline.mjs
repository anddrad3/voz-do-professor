import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { spawnSync } from 'node:child_process';
import { decryptBackup } from '../../server/modules/backup-crypto.js';
import { homedir } from 'node:os';
import { join } from 'node:path';
const root = join(homedir(), '.codex', 'private', 'voz-professor');
const [from, to, cutoff] = process.argv.slice(2);
if (!/^20[0-9]{2}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}[+-][0-9]{2}:[0-9]{2}$/.test(cutoff))
  throw Error('Timestamp with UTC offset required.');
const args = [from, to];
if (from === to || !args.every((s) => /^hostgator-(live|frozen)-[0-9]{8}$/.test(s)))
  throw Error('Use private snapshots only.');
const key = readFileSync(join(root, 'backup-private.pem'));
const parts = [];
for (const dir of args) {
  const raw = gunzipSync(
    decryptBackup(readFileSync(join(root, dir, 'latest.sqlite.gz.enc')), key),
    { maxOutputLength: 64 * 1024 * 1024 },
  );
  const len = Buffer.alloc(4);
  len.writeUInt32LE(raw.length);
  parts.push(len, raw);
}
const script = String.raw`
import sqlite3,sys,struct,re,collections,datetime
def open_db():
    n=struct.unpack('<I',sys.stdin.buffer.read(4))[0]
    b=bytearray(sys.stdin.buffer.read(n))
    assert b[:16]==b'SQLite format 3\x00' and len(b)==n
    b[18:20]=bytes((1,1))
    db=sqlite3.connect(':memory:')
    db.deserialize(bytes(b))
    db.execute("pragma trusted_schema=off")
    db.execute("pragma query_only=on")
    assert db.execute("pragma integrity_check").fetchone()[0]=='ok'
    assert not db.execute("pragma foreign_key_check").fetchall()
    return db
a,b=open_db(),open_db()
tables=lambda db: sorted(db.execute("select name,sql from sqlite_master where type='table'").fetchall())
assert tables(a)==tables(b)
unchanged=0
unexpected=False
cutoff=int(datetime.datetime.fromisoformat(sys.argv[1]).timestamp()*1000)
assert 1000000000000<cutoff<9999999999999
for t,_ in tables(a):
    assert re.fullmatch(r'[a-zA-Z_0-9]+',t)
    rows=lambda db:collections.Counter(db.execute('select * from "'+t+'"'))
    x,y=rows(a),rows(b)
    if x==y:
        unchanged+=1
    else:
        print(t, 'new or updated',sum((y-x).values()),'removed or updated',sum((x-y).values()))
        if t=='member_limits':
            expired=all(int(r[2])<=cutoff for r in x-y)
            print('prior limits expired by snapshot time:',expired)
            unexpected |= not expired
        else:
            unexpected=True
print('equal tables',unchanged,'of',len(tables(a)))
if unexpected:sys.exit(2)
`;
const input = Buffer.concat(parts);
const result = spawnSync('python', ['-I', '-c', script, cutoff], {
  input,
  windowsHide: true,
});
for (const b of parts) b.fill(0);
key.fill(0);
input.fill(0);
if (result.status === 2) {
  console.error(result.stdout.toString('utf8'));
  process.exit(2);
}
if (result.status !== 0) throw Error('Isolated comparison failed');
console.log(result.stdout.toString('utf8'));
