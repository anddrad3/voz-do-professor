// Offline source backup + current private files, never the active SQLite database.
// The live tar.gz arrives via stdin from a pinned SSH connection.
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createHash, createPublicKey } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { parseEnv } from 'node:util';
import { gzipSync } from 'node:zlib';
import { decryptBackup, encryptBackup } from '../../server/modules/backup-crypto.js';
import { aiConfig } from '../../server/modules/gemini.js';

const sha = (data) => createHash('sha256').update(data).digest();
function check(result) {
  if (!result) throw Error('Rejected');
}
function read(tar) {
  const program = String.raw`
import sys, tarfile, json, base64, pathlib
data={}
with tarfile.open(fileobj=sys.stdin.buffer, mode='r|gz') as archive:
    for f in archive:
        if not f.isfile() or not (f.name.startswith('shared/private/') or f.name.endswith('/.env')):
            continue
        if f.size>262144:
            continue
        if '..' in f.name.split('/'):
            raise ValueError()
        name=pathlib.PurePosixPath(f.name).name
        if name in data:
            raise ValueError()
        data[name]=base64.b64encode(archive.extractfile(f).read()).decode('ascii')
print(json.dumps(data))
`;
  const r = spawnSync('python', ['-I', '-c', program], { input: tar, windowsHide: true });
  check(r.status === 0);
  const files = JSON.parse(r.stdout);
  r.stdout.fill(0);
  const env = parseEnv(Buffer.from(files['.env'], 'base64').toString());
  const get = (path) => Buffer.from(files[path.split('/').at(-1)], 'base64');
  const mfa = get(env.MEMBER_MFA_KEY_PATH);
  const instagram = JSON.parse(get(env.INSTAGRAM_CREDENTIALS_PATH));
  const mail = env.MEMBER_MAIL_KEY;
  check(mfa.length === 32 && mail?.length >= 32 && env.GEMINI_API_KEY?.length > 20);
  check(/^\d{1,40}$/.test(instagram.userId) && /^[a-zA-Z0-9_.|\-]{20,4096}$/.test(instagram.token));
  check(
    !instagram.revoked &&
      (instagram.mode === 'unified'
        ? instagram.expiresAt === null
        : instagram.expiresAt > Date.now()),
  );
  // Only the same settings used by aiConfig in production, no target credentials from the shell.
  for (const key of Object.keys(process.env))
    if (/^(AI_|GEMINI_|ADMIN_ORIGIN|PUBLIC_ORIGIN)/.test(key)) delete process.env[key];
  for (const [key, value] of Object.entries(env))
    if (/^(AI_|GEMINI_)/.test(key)) process.env[key] = value;
  const ai = aiConfig();
  delete ai.origin;
  check(
    Number.isFinite(ai.monthlyBudgetBrl) &&
      ai.monthlyBudgetBrl <= 25 &&
      ai.key === env.GEMINI_API_KEY,
  );
  return { mfa: mfa.toString('base64'), mail, instagram, ai };
}
function run() {
  const [folder, keyFile, raw, fingerprint, target] = process.argv.slice(2);
  check(
    /^[0-9a-f]{64}$/.test(raw) &&
      sha(Buffer.from(raw, 'hex')).toString('hex').slice(0, 16) === fingerprint,
  );
  const pub = createPublicKey({
    key: { kty: 'OKP', crv: 'X25519', x: Buffer.from(raw, 'hex').toString('base64url') },
    format: 'jwk',
  }).export({ type: 'spki', format: 'pem' });
  const key = readFileSync(keyFile);
  const meta = JSON.parse(readFileSync(join(folder, 'app.json')));
  const tar = Buffer.concat(
    meta.chunks.map((n, i) => {
      check(n === 'app.' + i + '.enc');
      return decryptBackup(readFileSync(join(folder, n)), key);
    }),
  );
  check(meta.size === tar.length && meta.sha256 === sha(tar).toString('hex'));
  const old = read(tar);
  tar.fill(0);
  const live = readFileSync(0);
  check(live.length > 0 && live.length < 2097152);
  const data = read(live);
  live.fill(0);
  check(
    data.mfa === old.mfa &&
      data.mail === old.mail &&
      data.instagram.userId === old.instagram.userId,
  );
  data.backup = createPublicKey(key).export({ format: 'pem', type: 'spki' }).toString();
  key.fill(0);
  const body = Buffer.from(
    JSON.stringify({ version: 1, origin: 'https://vozdoprofessor.com.br', ...data }),
  );
  const encrypted = encryptBackup(Buffer.concat([sha(body), gzipSync(body)]), pub);
  body.fill(0);
  writeFileSync(target, encrypted, { flag: 'wx', mode: 0o600 });
  console.log(
    'OK source, member keys, Instagram account, encrypted SHA-256',
    sha(encrypted).toString('hex'),
  );
}
try {
  run();
} catch {
  console.error('Private delivery refused. Verify release, recipient and archive.');
  process.exitCode = 1;
}
