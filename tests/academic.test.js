// Regression coverage for the archived schema, available only in isolated tests.
process.env.LEGACY_ACADEMIC='true';
import { mail, verified } from './mail-fixture.js';
import { retrieveContext } from '../server/modules/agent-context.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { openDatabase } from '../server/db.js';
import { createApp, createAdminApp } from '../server/app.js';
import { setFeatures } from '../server/modules/settings.js';
import { defaultFeatures } from '../shared/features.js';
import { hash, token } from '../server/security.js';
import { TERMS_VERSION } from '../shared/terms.js';
import { academicSchema, migrateAcademic } from '../server/modules/academic.js';
import { primarySources } from '../shared/acervos.js';
test('hub aceita apenas dados autorizados, distingue conta e perfil e exige aprovação', async (t) => {
  const db = openDatabase(':memory:');
  setFeatures(db, { ...defaultFeatures(), members: true });
  const pub = createApp(db, { mail }).listen(0, '127.0.0.1'),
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
      password: token() + '!aA2',
      ...(await verified(db, username)),
      registration: 'Franca · SP', termsAccepted: true, termsVersion: TERMS_VERSION,
    });
    assert.equal(r.code, 201);
    return { ...r.value, cookie: r.cookie };
  };
  const a = await register('alice'),
    b = await register('bia');

  assert.equal((await call(null, '/academic')).code, 403);
  const features = {
    ...defaultFeatures(),
    members: true,
    academic: true,
    archive: true,
    knowledge: true,
  };
  setFeatures(db, features);
  migrateAcademic(db);
  assert.equal((await call(null, '/academic')).value.items.length, primarySources.length);
  const profile = {
    title: 'Perfil editorial',
    kind: 'Perfil acadêmico',
    area: 'História',
    keywords: ['História'],
    consent: true,
    summary: 'Estudo da escola pública brasileira.',
  };
  const work = {
    ...profile,
    kind: 'Artigo',
    title: 'Pesquisa de teste',
    authors: ['Autor de teste'],
    license: 'Link autorizado',
    origin: 'Produção do autor',
    url: 'https://instituicao.example/meu-trabalho',
    showProfile: true,
    cites: [primarySources[0][0]],
    references: 'Lei de outubro de 1827',
  };
  for (const partial of [
    { consent: false },
    { url: 'abc' },
    { url: 'file:///teste' },
    { reviewed: true },
    { member_id: b.user.id },
    { cites: work.cites, references: '' },
  ]) {
    assert.equal(academicSchema.safeParse({ ...work, ...partial }).success, false);
  }
  assert.equal((await call(null, '/member/academic', work)).code, 401);
  for (const [who, input] of [
    [a, profile],
    [a, work],
  ]) {
    const r = await call(who, '/member/academic', input);
    assert.equal(r.code, 201);
    const key = r.value.id;
    assert.equal((await call(null, '/academic/' + key)).code, 404);
    const review = '/admin/academic/' + key + '/review',
      data = { decision: 'approved', verified: true };
    assert.equal((await call(a, review, data)).code, 403);
    assert.equal((await call(owner, review, { decision: 'approved' })).code, 403);
    assert.equal((await call(owner, review, data)).code, 200);
    assert.equal((await call(owner, review, data)).code, 409);
    const entry = (await call(null, '/academic/' + key)).value;
    assert.equal(entry.title, input.title);
    assert.equal(entry.member_id, undefined);
    if (input === work) assert.equal(entry.linked[0].title, profile.title);
  }
  const sharp = (await import('sharp')).default;
  const img = (
    await sharp({ create: { width: 120, height: 160, channels: 3, background: 'white' } })
      .jpeg()
      .toBuffer()
  ).toString('base64');
  const fileUrl = (id) =>
    'http://127.0.0.1:' + pub.address().port + '/api/academic/' + id + '/media';
  const doc = await call(b, '/member/academic', {
    ...work,
    title: 'Documento anexo',
    url: '',
    pages: [img],
    cites: [],
    keywords: ['Origem'],
  });
  assert.equal(doc.code, 201);
  assert.equal((await fetch(fileUrl(doc.value.id))).status, 404);
  assert.equal(
    (
      await call(owner, '/admin/academic/' + doc.value.id + '/review', {
        decision: 'approved',
        verified: true,
      })
    ).code,
    200,
  );
  const result = await fetch(fileUrl(doc.value.id));
  assert.equal(result.headers.get('content-type'), 'application/pdf');
  assert.equal(
    Buffer.from(await result.arrayBuffer())
      .subarray(0, 5)
      .toString(),
    '%PDF-',
  );
  assert.equal((await call(b, '/member/academic/' + doc.value.id + '/withdraw', {})).code, 200);
  assert.equal((await fetch(fileUrl(doc.value.id))).status, 404);
  assert.equal(db.prepare('SELECT COUNT(*) n FROM academic_media').get().n, 0);
  const photo = await call(a, '/member/academic', { ...profile, portrait: img });
  assert.equal(photo.code, 201);
  assert.equal(
    (
      await call(owner, '/admin/academic/' + photo.value.id + '/review', {
        decision: 'approved',
        verified: true,
      })
    ).code,
    200,
  );
  assert.match((await fetch(fileUrl(photo.value.id))).headers.get('content-type'), /image\/jpeg/);
  assert.equal(
    (await call(null, '/academic?kind=' + encodeURIComponent(profile.kind))).value.items.length,
    1,
  );
  const refs = await call(a, '/member/academic/references', { text: primarySources[0][1] });
  assert.ok(refs.value.some((r) => r.id === primarySources[0][0]));
  assert.equal(
    (await call(b, '/member/academic', { ...profile, portrait: 'A'.repeat(120) })).code,
    400,
  );
  const results = (await call(null, '/academic?q=pesquisa')).value.items;
  assert.equal(results.length, 1);
  const workId = results[0].id;
  const trail = await call(
    null,
    '/academic/' + workId + '/path/' + primarySources[2][0] + '?type=all',
  );
  assert.equal(trail.value.steps[0].id, workId);
  assert.equal(trail.value.steps.at(-1).id, primarySources[2][0]);
  const graph = (await call(null, '/academic/' + workId + '/graph?type=citation')).value;
  assert.equal(graph.nodes.length, 2);
  assert.equal(graph.edges[0].reasons[0].type, 'citation');
  const reverse = (await call(null, '/academic/' + primarySources[0][0] + '/graph?type=citation'))
    .value;
  assert.equal(reverse.edges[0].reasons[0].type, 'citedBy');
  const thematic = (await call(null, '/academic/' + primarySources[0][0] + '/graph?type=topic'))
    .value;
  assert.ok(thematic.edges.length >= 1);
  assert.ok(thematic.edges.every((e) => e.reasons.every((r) => r.type === 'topic')));
  const research = { area: 'research', focus: [workId, primarySources[0][0]] };
  const context = retrieveContext(db, research, features);
  assert.equal(context[1].relationToFirst[0].type, 'citation');
  assert.ok(!JSON.stringify(context).includes(a.user.id));
  const url = '/member/academic/' + results[0].id + '/withdraw';
  assert.equal((await call(b, url, {})).code, 404);
  assert.equal((await call(a, url, {})).code, 200);
  assert.equal((await call(null, '/academic/' + results[0].id)).code, 404);
  assert.deepEqual(retrieveContext(db, research, features), []);
  setFeatures(db, { ...features, knowledge: false });
  assert.equal((await call(null, '/academic/' + primarySources[0][0] + '/graph')).code, 404);
  setFeatures(db, { ...features, archive: false });
  assert.equal((await call(null, '/academic/' + primarySources[0][0])).code, 404);
});

test('matriz de requisitos mantém os códigos e o novo modelo de acesso', async () => {
  const { requirementInfo } = await import('../server/modules/requirements.js');
  const rows = requirementInfo();
  assert.equal(new Set(rows.map((r) => r.id)).size, 66);
  assert.ok(rows.every((r) => r.status && r.current));
  assert.match(rows.find((r) => r.id === '5.1').current, /SMTP/);
});
test('descoberta externa limita a origem e mantém apenas metadados', async () => {
  const { openWorks } = await import('../server/modules/research-discovery.js');
  const items = await openWorks('ensino', async (url) => {
    assert.equal(url.origin, 'https://api.openalex.org');
    return new Response(
      JSON.stringify({
        results: [
          { id: 'https://openalex.org/W1', display_name: 'Teste local', abstract: 'privado' },
          { id: 'invalid', display_name: 'inválido' },
        ],
      }),
    );
  });
  assert.equal(items.length, 1);
  assert.equal(items[0].abstract, undefined);
});
