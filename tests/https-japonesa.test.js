import {mail,verified} from './mail-fixture.js';
// Isolated HTTPS contract for both roles. Generates only ephemeral test credentials.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { once } from 'node:events';
import { createServer, request } from 'node:https';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { TERMS_VERSION } from '../shared/terms.js';
import { openDatabase } from '../server/db.js';
import { createApp } from '../server/app.js';
import { createPrivateVault } from '../shared/private-vault.js';
import { launchJapanese } from '../server/modules/japanese-launch.js';
import { settings, setFeatures } from '../server/modules/settings.js';
import { passwordHash } from '../server/security.js';
import { totp, base32 } from '../server/modules/totp.js';

test('HTTPS isolado na subpasta com segundo fator, sessões separadas e expiração', async (t) => {
  const directory = mkdtempSync(join(tmpdir(), 'voz-tls-'));
  const certPath = join(directory, 'loopback.pem');
  const mfaPath = join(directory, 'test.key');
  const previous = process.env;
  const db = openDatabase(':memory:');
  let server;
  t.after(async () => {
    if (server?.listening) {
      server.closeAllConnections();
      await new Promise((resolve) => server.close(resolve));
    }
    db.close();
    process.env = previous;
    rmSync(directory, { recursive: true, force: true });
  });
  const bundled = 'C:/Program Files/Git/usr/bin/openssl.exe';
  const openssl = process.platform === 'win32' && existsSync(bundled) ? bundled : 'openssl';
  const key = execFileSync(
    openssl,
    [
      'req',
      '-x509',
      '-newkey',
      'ec',
      '-pkeyopt',
      'ec_paramgen_curve:P-256',
      '-days',
      '1',
      '-nodes',
      '-keyout',
      '-',
      '-out',
      certPath,
      '-subj',
      '/CN=127.0.0.1',
      '-addext',
      'subjectAltName=IP:127.0.0.1',
    ],
    { stdio: ['ignore', 'pipe', 'pipe'] },
  );
  const cert = readFileSync(certPath);
  writeFileSync(mfaPath, randomBytes(32), { flag: 'wx', mode: 0o600 });
  const ownerPassword = randomBytes(24).toString('hex');
  const ownerKey = base32(randomBytes(20));
  db.prepare('INSERT INTO admin_users VALUES(?,?,?)').run(
    'owner',
    'Gestão',
    await passwordHash(ownerPassword),
  );
  db.prepare('INSERT INTO admin_factors(user_id,secret) VALUES(?,?)').run('owner', ownerKey);
  setFeatures(db, { content: true, survey: false });
  server = createServer({ key, cert });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const origin = 'https://127.0.0.1:' + server.address().port;
  const prefix = '/voz-do-professor';
  process.env = {
    BASE_PATH: prefix,
    ADMIN_WEB_ENABLED: 'true',
    ADMIN_HTTPS: 'true',
    ADMIN_ORIGIN: origin,
    PUBLIC_ORIGIN: origin,
    NODE_ENV: 'production',
    MEMBER_MFA_KEY_PATH: mfaPath,
    AI_ENABLED: 'false',
  };
  assert.equal(launchJapanese(db), false);
  process.env.JAPANESE_LAUNCH = 'true';
  const inbox = join(directory, 'inbox.json');
  process.env.JAPANESE_INBOX_SETUP = inbox;
  writeFileSync(inbox, '{}');
  assert.throws(() => launchJapanese(db));
  assert.equal(settings(db).features.members, false);
  const { publicKey, backup } = await createPrivateVault(randomBytes(32).toString('hex'));
  writeFileSync(inbox, JSON.stringify({ publicKey, backup }));
  assert.equal(launchJapanese(db), true);
  writeFileSync(inbox, '{}');
  const flags = settings(db).features;
  for (const name of ['members','agent'])
    assert.equal(flags[name], true);
  for(const name of ['academic','archive','knowledge']) assert.equal(flags[name],false);
  assert.equal(flags.survey, false);
  setFeatures(db, { ...flags, agent: false });
  assert.equal(launchJapanese(db), false);
  assert.equal(settings(db).features.agent, false);
  server.on('request', createApp(db,{mail}));
  const call = (path, body, session, expected = 200,method=body?"POST":"GET") =>
    new Promise((resolve, reject) => {
      const req = request(
        origin + prefix + '/api/' + path,
        {
          agent: false,
          ca: cert,
          rejectUnauthorized: true,
          method,
          headers: {
            origin,
            'content-type': 'application/json',
            ...(session ? { cookie: session.cookie, 'x-csrf-token': session.data.csrf } : {}),
          },
        },
        (res) => {
          let raw = '';
          res.setEncoding('utf8');
          res.on('data', (chunk) => (raw += chunk));
          res.on('end', () => {
            try {
              assert.equal(res.statusCode, expected, path + ' HTTP ' + res.statusCode);
              assert.equal(res.headers['cache-control'], 'no-store');
              assert.ok(res.headers['strict-transport-security']);
              const set = res.headers['set-cookie']?.[0];
              if (set) {
                for (const attr of ['HttpOnly', 'SameSite=Strict', 'Secure'])
                  assert.ok(set.split('; ').includes(attr), attr);
                const scope = path.startsWith('admin/') ? '/api/admin' : '/api';
                assert.ok(set.split('; ').includes('Path=' + prefix + scope));
              }
              resolve({ cookie: set?.split(';')[0], data: JSON.parse(raw) });
            } catch (e) {
              reject(e);
            }
          });
        },
      );
      req.on('error', reject);
      req.setTimeout(5000, () => req.destroy(Error('Tempo esgotado no ensaio TLS')));
      req.end(body ? JSON.stringify(body) : undefined);
    });
  const teacher = { username: 'docente', password: randomBytes(24).toString('hex')+'!aA1' };
  const first = await call(
    'member/register',
    { ...teacher, ...await verified(db,teacher.username), registration: 'Franca · SP', termsAccepted: true, termsVersion: TERMS_VERSION },
    null,
    201,
  );
  assert.equal('owner' in (await call('member/space',null,first)).data,false);
  await call('sala/gestao', null, first, 404);
  await call('admin/dashboard', null, first, 403);
  await call('admin/community/members', null, first, 403);
  const personal={payload:'{"favorites":[]}',revision:0,favorites:[]};
  assert.equal((await call('member/space',personal,first,200,'PUT')).data.revision,1);
  assert.equal((await call('member/space',null,first)).data.payload,personal.payload);
  await call('member/space',personal,first,409,'PUT');
  const published = await call('member/inbox-key', null, first);
  assert.ok(published.data.publicKey === publicKey && !('backup' in published.data));
  const setup = await call('member/mfa/start', { password: teacher.password }, first);
  const step = Math.floor(Date.now() / 30000);
  const activated = await call(
    'member/mfa/confirm',
    { code: totp(setup.data.secret, step) },
    first,
  );
  assert.ok(activated.data.user.mfaEnabled && activated.cookie !== first.cookie);
  assert.equal((await call('member/session', null, first)).data.user, null);
  await call('member/login', teacher, null, 401);
  const member = await call('member/login', {
    ...teacher,
    code: totp(setup.data.secret, step + 1),
  });
  assert.equal(member.data.user.username, teacher.username);
  assert.equal((await call('admin/auth/session', null, member)).data.user, null);
  await call('admin/auth/login', { password: ownerPassword }, null, 401);
  const admin = await call('admin/auth/login', { password: ownerPassword, code: totp(ownerKey) });
  assert.equal(admin.data.user.role, 'admin');
  assert.equal((await call('member/session', null, admin)).data.user, null);
  assert.equal((await call('admin/auth/session', null, admin)).data.user.role, 'admin');
  db.prepare('UPDATE member_sessions SET last_activity=?').run(Date.now() - 901000);
  assert.equal((await call('member/session', null, member)).data.user, null);
});
