// Only the encrypted offline backup is read. Never contact Meta or open the live database.
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { spawnSync } from 'node:child_process';
import { decryptBackup } from '../../server/modules/backup-crypto.js';

const inspect = String.raw`
import datetime as dt, json, sqlite3, sys
from urllib.parse import quote
start=dt.datetime.fromisoformat(sys.argv[1])
assert start.utcoffset() is not None
def later(value):
    return bool(value and dt.datetime.fromisoformat(value.replace('Z','+00:00'))>=start)
raw=bytearray(sys.stdin.buffer.read())
assert raw[:16]==b'SQLite format 3\0'
raw[18:20]=bytes([1,1])
db=sqlite3.connect(':memory:')
db.deserialize(bytes(raw))
del raw
db.execute('pragma trusted_schema=off')
db.execute('pragma query_only=on')
assert db.execute('pragma integrity_check').fetchone()[0]=='ok'
assert not db.execute('pragma foreign_key_check').fetchall()
def metadata(k):
    row=db.execute("SELECT value FROM metadata WHERE key=?",(k,)).fetchone()
    return json.loads(row[0]) if row else {}
def canonical(caption,uid):
    url='https://vozdoprofessor.com.br/?utm_source=instagram&utm_medium=social&utm_campaign=noticias#/detalhe/'+quote(uid,safe='')
    return ('Leia no portal: '+url in (caption or '').splitlines()
            and 'alwaysdata.net' not in caption.lower())
cfg=metadata('instagram-settings')
print('publisher',cfg.get('enabled'),cfg.get('mode'),cfg.get('startHour'),cfg.get('endHour'))
snapshot=metadata('instagram-profile')
feed={p['id']:p for p in snapshot.get('posts',[])}
print('official cache',snapshot.get('updatedAt'),'error',bool(snapshot.get('error')))
pending=invalid=ambiguous=published=confirmed=reels=new_ambiguous=0
for uid,status,caption,media,stamp,asset in db.execute(
        "SELECT record_id,status,caption,media_id,updated_at,asset FROM instagram_queue"):
    if status in ('uncertain','confirmed-unresolved'):
        ambiguous+=1
        new_ambiguous+=int(later(stamp))
    if status in ('identified','scheduled','failed','preparing','publishing'):
        pending+=1
        if (caption or asset) and not canonical(caption,uid):
            invalid+=1
    if status=='published' and later(stamp):
        published+=1
        post=feed.get(media,{})
        if (later(post.get('timestamp')) and canonical(caption,uid)
            and canonical(post.get('caption'),uid) and post.get('permalink')):
            confirmed+=1
            reels+=int((asset or '').endswith('.mp4'))
print('active queue',pending,'link issues',invalid,'unresolved incl. historical',ambiguous)
print('published after cutoff',published,'matched official posts with new links',confirmed,'including reels',reels)
for state,reason,total in db.execute("""SELECT status,CASE
        WHEN error='Sem foto autorizada disponível. Publicação suspensa.' THEN 'photo'
        WHEN error='Confira a fonte, o resumo e a versão publicada.' THEN 'editorial'
        ELSE 'other' END AS reason,count(*) FROM instagram_queue
        WHERE julianday(created_at)>=julianday(?) GROUP BY status,reason""",(sys.argv[1],)):
    print('since cutoff',state,reason,total)
editions=0
for begin,end,status in db.execute("SELECT started_at,finished_at,status FROM ai_daily_runs ORDER BY started_at"):
    if not later(begin):
        continue
    news=0
    if end:
        for (data,) in db.execute("""SELECT data FROM records WHERE kind='content' AND status='published'
                AND demo=0 AND updated_at BETWEEN ? AND ? AND id GLOB 'auto-*'""",(begin,end)):
            item=json.loads(data)
            news+=int(bool(item.get('automatic') and item.get('type')=='Notícia'
                           and (item.get('sourceUrl') or '').startswith('https://')))
    print('edition',begin,status,'new sourced news',news)
    editions+=int(status in ('completed','partial') and news>0)
metrics=0
for day,count,raw in db.execute('SELECT day,followers,details FROM instagram_metrics'):
    d=json.loads(raw)
    if later(d.get('collectedAt')):
        ok=bool(count is not None and d.get('status')=='finished' and d.get('posts') and not d.get('error'))
        print('insights',day,'complete',ok)
        metrics+=int(ok)
db.close()
if (invalid or new_ambiguous or published!=confirmed or not (editions and reels and metrics)
        or snapshot.get('error') or not cfg.get('enabled') or cfg.get('mode')!='api'):
    sys.exit(2)
`;

let key, zipped, raw;
try {
  const [input, keyFile, cutoff] = process.argv.slice(2);
  if (!input.endsWith('.sqlite.gz.enc') || !/T\d\d:\d\d:\d\d[+-]\d\d:\d\d$/.test(cutoff))
    throw Error();
  key = readFileSync(keyFile);
  zipped = decryptBackup(readFileSync(input), key);
  raw = gunzipSync(zipped, { maxOutputLength: 64 * 1024 * 1024 });
  const result = spawnSync('python', ['-I', '-c', inspect, cutoff], {
    input: raw,
    windowsHide: true,
  });
  if (![0, 2].includes(result.status)) throw Error();
  console.log(result.stdout.toString('utf8').trim());
  if (result.status === 2) console.log('Evidências incompletas. Preserve a origem.');
  process.exitCode = result.status;
} catch {
  console.error('Não foi possível conferir a cópia. Preserve a origem.');
  process.exitCode = 1;
} finally {
  key?.fill(0);
  zipped?.fill(0);
  raw?.fill(0);
}
