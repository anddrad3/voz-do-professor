import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { openDatabase, records } from '../server/db.js';
import { createApp } from '../server/app.js';
import { catalogPage } from '../server/modules/catalog.js';
import { readingHtml } from '../server/modules/reading-html.js';
import { filterRecords } from '../shared/filter.js';

function catalog(t) {
  const db = openDatabase(':memory:');
  t.after(() => db.close());
  const insert = db.prepare(
    "INSERT INTO records(id,kind,data,status,updated_at) VALUES(?,'content',?,?,?)",
  );
  function add(id, title, other = {}, status = 'published') {
    const news = {
      title,
      type: 'Notícia',
      sourceUrl: 'https://example.org/' + id,
      city: 'Franca',
      state: 'SP',
      level: 'Todos',
      ...other,
    };
    insert.run(id, JSON.stringify(news), status, '2026-12-20');
  }
  return { db, add };
}

test('Corte anterior à paginação mantém ordenação, filtros, tags, outras categorias e dados originais', (t) => {
  const { db, add } = catalog(t);
  for (let i = 0; i < 52; i++) {
    add('a' + i, 'Parcelamento de imóveis rurais', { tags: ['Educação', 'Brasil'] });
    add('b' + i, 'Salário dos professores', { tags: ['SP'] });
  }
  add('law', 'Norma estadual', { type: 'Legislação', tags: ['Acre'] });
  add('other', 'Escola pública', { city: 'Santos' });
  add('wage', 'Piso docente', { type: 'Piso salarial' });
  add('draft', 'Carreira docente', {}, 'draft');
  const before = records(db, 'content', false);
  const query = { city: 'Franca', type: 'Notícia', q: 'educacao SP' };
  const pages = [1, 2, 3].map((page) => catalogPage(db, { ...query, page }));
  assert.deepEqual(
    pages.map((p) => [p.page, p.pages, p.total, p.items.length]),
    [
      [1, 3, 52, 24],
      [2, 3, 52, 24],
      [3, 3, 52, 4],
    ],
  );
  const visible = pages.flatMap((p) => p.items);
  assert.equal(new Set(visible.map((r) => r.id)).size, 52);
  assert.ok(visible.every((r) => r.id.startsWith('b') && r.tags.join() === 'Educação,SP'));
  assert.equal(catalogPage(db, {}).total, 54);
  assert.equal(catalogPage(db, { page: 999 }).page, 3);
  assert.equal(catalogPage(db, { q: 'imóveis' }).total, 0);
  assert.equal(catalogPage(db, { type: 'Legislação' }).items[0].tags[0], 'Acre');
  assert.deepEqual(records(db, 'content', false), before);
});

test('Edição, reversão e arquivamento têm efeito imediato sem gravar classificação no banco', (t) => {
  const { db, add } = catalog(t);
  add('id', 'Concurso para professores');
  assert.equal(catalogPage(db, {}).total, 1);
  db.exec('BEGIN');
  db.prepare("UPDATE records SET data=json_set(data,'$.title',?)").run('Resultado do Enamed');
  assert.equal(catalogPage(db, {}).total, 0);
  db.exec('ROLLBACK');
  assert.equal(catalogPage(db, {}).total, 1);
  db.exec("UPDATE records SET status='archived'");
  assert.equal(catalogPage(db, {}).total, 0);
});

test('HTML sem JS e API aplicam a curadoria na seção e preservam consulta direta, busca geral e favoritos', async (t) => {
  const { db, add } = catalog(t);
  add('rural', 'Parcelamento de imóveis rurais', { tags: ['Educação', 'Brasil'] });
  add('med', 'Resultados do Enamed');
  add('school', 'Escolas públicas de Franca');
  add('draft', 'Professores e formação', {}, 'draft');
  const { html, catalog: bootstrap } = readingHtml(db);
  assert.match(html, /leitura\/school/);
  assert.doesNotMatch(html, /leitura\/(rural|med|draft)/);
  assert.match(readingHtml(db, { id: 'rural' }).html, /Parcelamento/);
  const server = createApp(db).listen(0, '127.0.0.1');
  await once(server, 'listening');
  try {
    const base = 'http://127.0.0.1:' + server.address().port + '/api/';
    const get = async (path) => {
      const res = await fetch(base + path);
      assert.equal(res.status, 200);
      return res.json();
    };
    const page = await get('catalog/content?page=1');
    assert.deepEqual(page, bootstrap);
    assert.deepEqual(
      page.items.map((i) => i.id),
      ['school'],
    );
    const all = await get('records/content');
    assert.equal(all.length, 3);
    assert.deepEqual(
      filterRecords(all, { q: 'educacao' })
        .map((i) => i.id)
        .sort(),
      ['med', 'school'],
    );
    const saved = all.find((i) => i.id === 'rural');
    assert.equal(saved.title, 'Parcelamento de imóveis rurais');
    assert.deepEqual(saved.tags, ['Brasil']);
    assert.deepEqual((await get('record/rural')).tags, saved.tags);
    assert.equal((await fetch(base + 'record/draft')).status, 404);
  } finally {
    server.closeAllConnections();
    server.close();
  }
});
