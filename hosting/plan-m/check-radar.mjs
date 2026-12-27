// Compare both implementations without printing contact details or writing school data.
import { openSchoolCatalog, SCHOOL_STATES } from '../../server/modules/schools.js';
import { spawnSync } from 'node:child_process';
import { isDeepStrictEqual } from 'node:util';
import { resolve } from 'node:path';
const file = resolve(process.argv[2]);
const old = openSchoolCatalog(file);
const city = { scope: 'city', state: 'SP', city: 'Franca' };
const bounds = { ...city, south: -21, north: -20, west: -48, east: -47 };
const first = old.search(city).items[0];
const cases = [
  ['metadata', {}, old.metadata()],
  ['cities', { state: 'SP' }, old.cities('SP')],
  ['', city, old.search(city)],
  ['', { ...city, page: 2 }, old.search({ ...city, page: 2 })],
  ['item/' + first.id, {}, old.school(first.id)],
  ['map', bounds, old.map(bounds)],
  ['', {}, old.search({})],
  ['', { scope: 'state', state: 'MG' }, old.search({ scope: 'state', state: 'MG' })],
];
old.close();
const proc = spawnSync(
  'python',
  [
    '-c',
    `
import sys,json
from pathlib import Path
sys.path.insert(0,'hosting/plan-m')
from radar import search
payload=json.load(sys.stdin)
def call(case):
    action,params=case
    return search(Path(payload['file']),action,{k:[str(v)] for k,v in params.items()},payload['states'])
print(json.dumps([call(case) for case in payload['cases']]))
`,
  ],
  {
    input: JSON.stringify({ file, states: SCHOOL_STATES, cases: cases.map(([a, p]) => [a, p]) }),
    maxBuffer: 8000000,
    env: { ...process.env, PYTHONUTF8: '1' },
  },
);
if (proc.status !== 0) throw Error('Falha na verificação Python do Radar.');
const values = JSON.parse(proc.stdout);
for (const [i, [action, , expected]] of cases.entries()) {
  if (!isDeepStrictEqual(values[i], JSON.parse(JSON.stringify(expected))))
    throw Error('Divergência no caso ' + i + ' ' + action);
}
console.log('Radar: ' + cases.length + ' comparações integrais passaram.');
