import {mail,verified} from './mail-fixture.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { randomUUID, randomBytes, generateKeyPairSync } from 'node:crypto';
import { createApp, createAdminApp } from '../server/app.js';
import { openDatabase } from '../server/db.js';
import { defaultFeatures } from '../shared/features.js';
import { setFeatures } from '../server/modules/settings.js';
import {
  createPrivateVault,
  unlockPrivateVault,
  sealPrivate,
  openPrivate,
} from '../shared/private-vault.js';
import { memberMfa } from '../server/modules/member-mfa.js';
import { totp } from '../server/modules/totp.js';
import { TERMS_VERSION } from '../shared/terms.js';

test('cofre ECDH autentica conteúdo/contexto, recusa outra chave/frase e suporta item grande', async () => {
  const a = await createPrivateVault('Uma frase privada de teste A!'),
    b = await createPrivateVault('Uma frase privada de teste B!');
  const payload = { text: 'Conteúdo privado '.repeat(3000) },
    context = 'member:test:item:test';
  const envelope = await sealPrivate(payload, a.publicKey, context);
  assert.ok(!JSON.stringify(envelope).includes('Conteúdo'));
  const privateKey = await unlockPrivateVault(
    a.publicKey,
    a.backup,
    'Uma frase privada de teste A!',
  );
  assert.equal(privateKey.extractable, false);
  assert.deepEqual(await openPrivate(envelope, privateKey, context), payload);
  await assert.rejects(openPrivate(envelope, b.privateKey, context));
  await assert.rejects(openPrivate(envelope, privateKey, 'outro'));
  await assert.rejects(unlockPrivateVault(a.publicKey, a.backup, 'Frase incorreta para o cofre'));
  const tampered = {
    ...envelope,
    ciphertext: (envelope.ciphertext[0] === 'A' ? 'B' : 'A') + envelope.ciphertext.slice(1),
  };
  await assert.rejects(openPrivate(tampered, privateKey, context));
});

test('contas isolam cofre por sessão, rejeitam BOLA/CSRF/privilégios e expiram sem renovação por leitura', async () => {
  const db = openDatabase(':memory:');
  const previous = process.env.PUBLIC_ORIGIN;
  process.env.PUBLIC_ORIGIN = 'https://portal.example';
  setFeatures(db, { ...defaultFeatures(), members: true, agent: true });
  const app = createApp(db,{mail}).listen(0, '127.0.0.1'),
    admin = createAdminApp(db).listen(0, '127.0.0.1');
  await Promise.all([once(app, 'listening'), once(admin, 'listening')]);
  const base = `http://127.0.0.1:${app.address().port}/api/member`,
    authBase = `http://127.0.0.1:${admin.address().port}/api/admin`;
  const call = (route, method = 'GET', body, member, extra = {}) =>
    fetch(base + route, {
      method,
      headers: {
        Origin: 'https://portal.example',
        'Content-Type': 'application/json',
        Cookie: member?.cookie || '',
        'X-CSRF-Token': member?.csrf || '',
        ...extra,
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
  const signup = async (name) => {
    const r = await call('/register', 'POST', {
      username: name,
      password: 'Senha-de-teste-muito-longa1', ...await verified(db,name),
      registration: 'Franca · SP', termsAccepted: true, termsVersion: TERMS_VERSION,
    });
    assert.equal(r.status, 201);
    return { ...(await r.json()), cookie: r.headers.get('set-cookie').split(';')[0] };
  };
  try {
    assert.equal(
      (
        await call('/register', 'POST', {
          username: 'ataque',
          password: 'Senha-muito-longa',
          registration: 'Franca · SP', termsAccepted: true, termsVersion: TERMS_VERSION,
          role: 'admin',
        })
      ).status,
      400,
    );
    const a = await signup('professor-a'),
      b = await signup('professor-b');
    assert.notEqual(a.user.id, b.user.id);
    assert.match(a.cookie, /^voz_member=/);
    assert.equal(a.user.role, undefined);
    const keys = await createPrivateVault('Minha frase privada de teste A');
    assert.equal(
      (await call('/keys', 'POST', { publicKey: keys.publicKey, backup: keys.backup }, a)).status,
      200,
    );
    const id = randomUUID(),
      context = `member:${a.user.id}:item:${id}`,
      envelope = await sealPrivate({ text: 'sigilo importante' }, keys.publicKey, context);
    assert.equal(
      (
        await call('/vault/' + id, 'PUT', { envelope, revision: 0 }, a, {
          'X-CSRF-Token': 'invalid',
        })
      ).status,
      403,
    );
    assert.equal((await call('/vault/' + id, 'PUT', { envelope, revision: 0 }, a)).status, 200);
    assert.equal((await call('/vault/' + id, 'GET', null, b)).status, 404);
    assert.equal((await call('/vault/' + id, 'DELETE', {}, b)).status, 404);
    assert.equal((await call('/vault/' + id, 'PUT', { envelope, revision: 0 }, b)).status, 400);
    assert.equal(
      (await call('/vault/' + id, 'PUT', { envelope, revision: 0, memberId: a.user.id }, b)).status,
      400,
    );
    assert.equal((await call('/vault/' + id, 'PUT', { envelope, revision: 0 }, a)).status, 409);
    assert.equal((await call('/vault/' + id, 'GET', null, a)).status, 200);
    assert.ok(!db.prepare('SELECT envelope FROM member_vault').get().envelope.includes('sigilo'));
    assert.equal(
      (await fetch(authBase + '/community/members', { headers: { Cookie: a.cookie } })).status,
      403,
    );
    assert.equal(
      (await call('/vault', 'GET', null, a, { Origin: 'https://evil.example' })).headers.get(
        'access-control-allow-origin',
      ),
      null,
    );
    db.prepare('UPDATE member_sessions SET last_activity=? WHERE member_id=?').run(
      Date.now() - 16 * 60000,
      a.user.id,
    );
    assert.equal((await call('/vault', 'GET', null, a)).status, 401);
    assert.equal((await call('/activity', 'POST', {}, a)).status, 401);
    const before = db
      .prepare('SELECT last_activity FROM member_sessions WHERE member_id=?')
      .get(b.user.id).last_activity;
    await call('/vault', 'GET', null, b);
    assert.equal(
      db.prepare('SELECT last_activity FROM member_sessions WHERE member_id=?').get(b.user.id)
        .last_activity,
      before,
    );
    for (const p of ['/.env', '/data/public-v2.sqlite', '/server/modules/member-auth.js'])
      assert.equal((await fetch(base.replace('/api/member', '') + p)).status, 404);
  } finally {
    app.closeAllConnections();
    admin.closeAllConnections();
    await Promise.all([new Promise((r) => app.close(r)), new Promise((r) => admin.close(r))]);
    db.close();
    if (previous === undefined) delete process.env.PUBLIC_ORIGIN;
    else process.env.PUBLIC_ORIGIN = previous;
  }
});

test('MFA de membro cifra segredo no banco e rejeita replay', () => {
  const db = openDatabase(':memory:');
  try {
    db.prepare(
      'INSERT INTO members(id,username,password,created_at,recovery_hash) VALUES(?,?,?,?,?)',
    ).run('m', 'prof', 'hash', Date.now(), 'recovery');
    const api = memberMfa(db, randomBytes(32)),
      m = db.prepare('SELECT * FROM members').get(),
      setup = api.start(m);
    assert.ok(
      !db.prepare('SELECT secret FROM member_mfa_pending').get().secret.includes(setup.secret),
    );
    assert.equal(api.confirm(m, 'abc'), false);
    assert.equal(api.confirm(m, totp(setup.secret)), true);
    const saved = db.prepare('SELECT * FROM members').get();
    assert.notEqual(saved.mfa_secret, setup.secret);
    assert.equal(api.consume(saved, totp(setup.secret)), false);
  } finally {
    db.close();
  }
});

import { hash, token } from '../server/security.js';
import { publishRecord } from '../server/domain.js';
import { STORY_CATEGORIES } from '../shared/story-categories.js';
test('fila privada, moderação, retirada, recuperação única, bloqueio e acesso público', async (t) => {
  const db = openDatabase(':memory:');
  setFeatures(db, { ...defaultFeatures(), members: true });
  const pub = createApp(db,{mail}).listen(0, '127.0.0.1'),
    adm = createAdminApp(db).listen(0, '127.0.0.1');
  await Promise.all([once(pub, 'listening'), once(adm, 'listening')]);
  t.after(() => {
    pub.close();
    adm.close();
    db.close();
  });
  const raw = token(),
    owner = { cookie: 'voz_session=' + raw, csrf: token() };
  db.prepare('INSERT INTO admin_users VALUES(?,?,?)').run('owner', 'Editor', 'unused');
  db.prepare('INSERT INTO admin_sessions VALUES(?,?,?,?)').run(
    hash(raw),
    'owner',
    Date.now() + 900000,
    owner.csrf,
  );
  const call = async (user, route, body, method = body ? 'POST' : 'GET') => {
    const management = route.startsWith('/admin/');
    const port = (management ? adm : pub).address().port;
    const response = await fetch('http://127.0.0.1:' + port + '/api' + route, {
      method,
      headers: {
        Origin: management
          ? process.env.ADMIN_ORIGIN || 'http://127.0.0.1:3002'
          : process.env.PUBLIC_ORIGIN || 'http://127.0.0.1:3001',
        Cookie: user?.cookie || '',
        'X-CSRF-Token': user?.csrf || '',
        'Content-Type': 'application/json',
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    return {
      code: response.status,
      value: await response.json().catch(() => null),
      cookie: response.headers.get('set-cookie')?.split(';')[0],
    };
  };
  const register = async (username) => {
    const r = await call(null, '/member/register', {
      username,
      password: token()+'!aA2', ...await verified(db,username),
      registration: 'Franca · SP', termsAccepted: true, termsVersion: TERMS_VERSION,
    });
    assert.equal(r.code, 201);
    return { ...r.value, cookie: r.cookie };
  };
  const a = await register('alice'),
    b = await register('bia');
  const queue = '/admin/community/',
    submit = '/member/submissions/';
  assert.equal((await call(a, queue + 'members')).code, 403);
  assert.equal((await call(null, '/member/submissions')).code, 401);
  assert.equal((await call(null, '/records/story')).code, 200);
  const previousKey = process.env.VDP_MODERATION_KEY;
  t.after(() => {
    if (previousKey) process.env.VDP_MODERATION_KEY=previousKey;
    else delete process.env.VDP_MODERATION_KEY;
  });
  const pair=generateKeyPairSync('ec',{namedCurve:'prime256v1'});
  process.env.VDP_MODERATION_KEY=pair.privateKey.export({format:'der',type:'pkcs8'}).toString('base64url');
  const { value: key } = await call(a, '/member/inbox-key');
  assert.equal(key.backup, undefined);
  const id = randomUUID(),
    ctx = 'submission:' + a.user.id + ':' + id + ':' + key.keyId;
  const story = {
    title: 'Relato de teste',
    body: 'Este texto para a fila privada tem mais de vinte caracteres.',
    anonymous: true,
    author: '',
    city: '',
    state: '',
    categories: [STORY_CATEGORIES[0]],
    consent: true,
  };
  const envelope = await sealPrivate(story, key.publicKey, ctx),
    payload = { keyId: key.keyId, envelope };
  assert.equal((await call(b, submit + id, payload)).code, 400);
  assert.equal((await call(a, submit + id, payload)).code, 201);
  assert.deepEqual((await call(b, '/member/submissions')).value, []);
  assert.equal((await call(b, submit + id + '/withdraw', {})).code, 404);
  const item = queue + 'submissions/' + id;
  const r = await call(owner, item);
  assert.equal(r.code, 200);
  assert.deepEqual(r.value, { story });
  assert.equal(db.prepare('SELECT envelope FROM member_submissions WHERE id=?').get(id).envelope.includes(story.title), false);
  for (const changes of [
    { body: '' },
    { consent: false },
    { sourceUrl: 'https://example.org' },
    { categories: ['errada'] },
    { automatic: true },
  ]) {
    assert.equal(
      (await call(owner, item + '/review', { action: 'approve', story: { ...story, ...changes } }))
        .code,
      400,
    );
  }
  const decision={action:'approve', privacyChecked:true, topicsChecked:true};
  assert.equal((await call(owner,item+'/review',{...decision,privacyChecked:false})).code,400);
  assert.equal((await call(owner,item+'/review',{...decision,topicsChecked:false})).code,400);
  assert.equal((await call(owner,item+'/review',{...decision,story})).code,400);
  const approval = await call(owner, item + '/review', decision);
  assert.equal(approval.code, 200);
  assert.equal((await call(owner, item + '/review', { action: 'approve', story })).code, 409);
  assert.equal((await call(null, '/records/story')).value.length, 1);
  const visible = async () => (await call(a, '/member/submissions')).value[0].record_id;
  assert.equal(await visible(), approval.value.recordId);
  db.exec('SAVEPOINT check_hidden');
  db.prepare('DELETE FROM records WHERE id=?').run(approval.value.recordId);
  assert.equal(await visible(), null);
  db.exec('ROLLBACK TO check_hidden; RELEASE check_hidden');
  assert.equal((await call(a, submit + id + '/withdraw', {})).code, 200);
  assert.equal((await call(null, '/records/story')).value.length, 0);
  assert.throws(() => publishRecord(db, approval.value.recordId, 'owner'), /retirada/);
  assert.equal((await call(owner, item)).code, 404);
  const recovery = { username: 'alice', password: token()+'!aA2', ...await verified(db,'alice','reset') };
  assert.equal((await call(null, '/member/recover', recovery)).code, 200);
  assert.equal((await call(null, '/member/recover', recovery)).code, 400);
  assert.equal((await call(a, '/member/submissions')).code, 401);
  assert.equal(
    (await call(owner, queue + 'members/' + b.user.id + '/status', { status: 'blocked' }, 'PUT'))
      .code,
    200,
  );
  assert.equal((await call(b, '/member/submissions')).code, 401);
});
