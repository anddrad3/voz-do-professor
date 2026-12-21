import test from 'node:test';
import assert from 'node:assert/strict';
import { rowSpan } from '../src/modules/masonry.js';
import { createPublicCache, publicTtl } from '../src/modules/public-cache.js';
import { openDatabase } from '../server/db.js';
import { createApp } from '../server/app.js';
import { once } from 'node:events';

test('masonry reserves complete untransformed height with the actual row gap', () => {
  for (const gap of [16, 20, 24, 32])
    for (const height of [93, 410, 587, 870]) {
      const span = rowSpan(height, 8, gap);
      assert.ok(span * 8 + (span - 1) * gap >= height);
    }
});
test('public cache deduplicates in-flight reads, expires, separates queries and retries failures', async () => {
  let now = 0,
    calls = 0,
    fail = false;
  const cache = createPublicCache(
    async (path) => {
      calls++;
      if (fail) throw Error('offline');
      return { path, calls };
    },
    () => now,
  );
  const [a, b] = await Promise.all([cache.get('/config'), cache.get('/config')]);
  assert.equal(a, b);
  assert.equal(calls, 1);
  now = 15001;
  await cache.get('/config');
  assert.equal(calls, 2);
  await cache.get('/catalog/content?city=Franca');
  await cache.get('/catalog/content?city=Batatais');
  assert.equal(calls, 4);
  fail = true;
  await assert.rejects(cache.get('/record/fail'));
  fail = false;
  await cache.get('/record/fail');
  assert.equal(calls, 6);
  assert.equal(publicTtl('/admin/profile'), 0);
  assert.equal(publicTtl('/assistant'), 0);
  cache.seed('/catalog/content?page=1', { items: ['first paint'] });
  assert.deepEqual(await cache.get('/catalog/content?page=1'), { items: ['first paint'] });
});
test('initial HTML carries only public config and escaped published catalog for network-free hydration', async () => {
  const db = openDatabase(':memory:');
  db.prepare('INSERT INTO records(id,kind,data,status,updated_at) VALUES(?,?,?,?,?)').run(
    'bootstrap-test',
    'content',
    JSON.stringify({
      title: '</script><script>unsafe()</script>',
      type: 'Notícia',
      body: 'Formação de professores da escola pública.',
      country: 'BR',
    }),
    'published',
    new Date().toISOString(),
  );
  db.prepare('INSERT INTO records(id,kind,data,status,updated_at) VALUES(?,?,?,?,?)').run(
    'secret-draft',
    'content',
    JSON.stringify({ title: 'PRIVATE_SENTINEL', type: 'Notícia', body: 'Educação básica.' }),
    'draft',
    new Date().toISOString(),
  );
  const server = createApp(db).listen(0, '127.0.0.1');
  await once(server, 'listening');
  try {
    const html = await (await fetch(`http://127.0.0.1:${server.address().port}/`)).text();
    const json = html.match(
      /<script type="application\/json" id="public-bootstrap">([\s\S]*?)<\/script>/,
    )?.[1];
    assert.ok(json);
    assert.ok(!json.includes('<script>'));
    assert.ok(!html.includes('PRIVATE_SENTINEL'));
    const data = JSON.parse(json);
    assert.equal(data.catalog.items[0].id, 'bootstrap-test');
    assert.ok(data.config.features.content);
    assert.equal(data.catalog.items[0].title, '</script><script>unsafe()</script>');
  } finally {
    await new Promise((r) => server.close(r));
    db.close();
  }
});
