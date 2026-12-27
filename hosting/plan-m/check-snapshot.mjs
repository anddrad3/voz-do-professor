// Compare only offline snapshots. The two processes share an anonymous pipe, never a plaintext file.
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { spawnSync } from 'node:child_process';
import { isDeepStrictEqual } from 'node:util';
import { decryptBackup } from '../../server/modules/backup-crypto.js';
import { openDatabase } from '../../server/db.js';
import { statistics } from '../../server/modules/statistics.js';
import { catalogPage } from '../../server/modules/catalog.js';
import { settings } from '../../server/modules/settings.js';
import { impactSummary } from '../../server/modules/impact.js';

const project = new URL('../../', import.meta.url);
const extract = String.raw`
import sys,json,sqlite3,zipfile
sys.path.insert(0,'tmp/hostgator/portal-check.zip')
from verify import verify
from reports import statistics
from runtime import features
from catalog import catalog
with zipfile.ZipFile(sys.path[0]) as z:
    rules=json.loads(z.read('contracts.json'))['rules']
data=bytearray(sys.stdin.buffer.read(67108865))
if len(data)>67108864 or data[:16]!=b'SQLite format 3\0':
    raise ValueError()
data[18:20]=bytes((1,1))
db=sqlite3.connect(':memory:')
db.deserialize(bytes(data))
data[:]=b''
db.execute('PRAGMA trusted_schema=OFF')
tables=verify(db)
db.row_factory=sqlite3.Row
flags=features(db,rules)
# Only the inputs needed for the two public projections. Exclude identities, tokens, messages, addresses.
projections={'records':"SELECT * FROM records WHERE status='published' AND demo=0",
 'metadata':"SELECT * FROM metadata WHERE key IN ('site-settings-v2','instagram-profile','statistics-ai')",
 'page_views':'SELECT * FROM page_views','traffic_monthly':'SELECT * FROM traffic_monthly',
 'statistics_queries':'SELECT * FROM statistics_queries','instagram_metrics':'SELECT * FROM instagram_metrics',
 'instagram_queue':'SELECT updated_at,status,planned_at FROM instagram_queue'}
values={name:[dict(r) for r in db.execute(sql)] for name,sql in projections.items()}
base=statistics(db,rules,flags,{})
cases=[base]
for category,state in [('Notícia',''),('Legislação',''),('Relatos',''),('','SP'),('Concurso público','')]:
    cases.append(statistics(db,rules,flags,{'from':[base['from']],'to':[base['to']],'category':[category],'state':[state]}))
queries=[{},dict(page='2'),dict(q='educação'),dict(state='SP'),dict(type='Legislação'),dict(city='Franca')]
pages=[catalog(db,q,flags,rules['news']) for q in queries]
db.close()
sys.stdout.buffer.write(json.dumps(dict(tables=len(tables),values=values,cases=cases,queries=queries,pages=pages),ensure_ascii=False).encode())
`;
function check() {
  const [input, key] = process.argv.slice(2);
  const zipped = decryptBackup(readFileSync(input), readFileSync(key));
  const raw = gunzipSync(zipped, { maxOutputLength: 64 * 1024 * 1024 });
  zipped.fill(0);
  const result = spawnSync('python', ['-I', '-c', extract], {
    cwd: project,
    input: raw,
    windowsHide: true,
    maxBuffer: 96 * 1024 * 1024,
  });
  raw.fill(0);
  if (result.status !== 0) throw Error('read');
  const { tables, values, cases, queries, pages } = JSON.parse(result.stdout);
  result.stdout.fill(0);
  const db = openDatabase(':memory:');
  let failed = false;
  try {
    db.exec(
      'DROP TABLE instagram_queue;CREATE TABLE instagram_queue(updated_at TEXT,status TEXT,planned_at TEXT)',
    );
    for (const [name, rows] of Object.entries(values)) {
      if (!rows.length) continue;
      const columns = Object.keys(rows[0]);
      if (![name, ...columns].every((n) => /^[a-z_]+$/.test(n))) throw Error('schema');
      const insert = db.prepare(
        'INSERT INTO ' +
          name +
          '(' +
          columns.join(',') +
          ') VALUES(' +
          columns.map(() => '?').join(',') +
          ')',
      );
      for (const row of rows) insert.run(...columns.map((c) => row[c]));
    }
    function compare(label, old, next) {
      const reference = JSON.parse(JSON.stringify(old));
      if (isDeepStrictEqual(reference, next)) return;
      failed = true;
      console.error(
        'Divergência em ' +
          label +
          ': ' +
          Object.keys(reference)
            .filter((k) => !isDeepStrictEqual(reference[k], next[k]))
            .join(', '),
      );
    }
    for (const [i, next] of cases.entries()) {
      const { from, to, state, category } = next;
      const { digest, ...report } = statistics(db, { from, to, state, category });
      report.impact = impactSummary(db, report, settings(db).features);
      delete report.views.updatedAt;
      delete next.views.updatedAt;
      compare('estatística ' + i, report, next);
    }
    for (const [i, q] of queries.entries()) compare('catálogo ' + i, catalogPage(db, q), pages[i]);
    if (failed) process.exitCode = 1;
    else
      console.log(
        'OK SQLite, integridade, MFA, ' +
          tables +
          ' tabelas, ' +
          cases.length +
          ' relatórios e ' +
          pages.length +
          ' consultas do catálogo.',
      );
  } finally {
    db.close();
  }
}
try {
  check();
} catch {
  console.error('Falha no ensaio local. Confira o pacote, a cópia cifrada e os pré-requisitos.');
  process.exitCode = 1;
}
