import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDatabase } from '../server/db.js';
import { impactSummary } from '../server/modules/impact.js';
import { impactPage } from '../src/modules/impact.js';
test('impacto isola a projeção pública, distingue métricas ausentes e respeita período, região e publicação', (t) => {
  const db = openDatabase(':memory:');
  t.after(() => db.close());
  const period = { from: '2026-10', to: '2026-12', state: 'SP' },
    features = { content: true };
  for (const [id, status, uf] of [
    ['n', 'published', 'SP'],
    ['d', 'draft', 'SP'],
    ['r', 'published', 'RJ'],
  ]) {
    db.prepare('INSERT INTO records(id,kind,data,status,updated_at,demo) VALUES(?,?,?,?,?,0)').run(
      id,
      'content',
      JSON.stringify({ title: 'Assunto <teste>', type: 'Notícia', state: uf }),
      status,
      '2026-11-15',
    );
    db.prepare("INSERT INTO page_views VALUES('2026-11-15','detalhe',?,7)").run(id);
    db.prepare("INSERT INTO page_views VALUES('2026-09-15','detalhe',?,23)").run(id);
  }
  db.prepare("INSERT INTO metadata VALUES('instagram-profile',?)").run(
    JSON.stringify({
      updatedAt: '2026-12-01',
      posts: [
        { timestamp: '2026-10-15', caption: 'não exibir', like_count: 0, comments_count: null },
        { timestamp: '2026-01-01', like_count: 500 },
      ],
    }),
  );
  const impact = impactSummary(db, period, features);
  assert.deepEqual(
    impact.news.map((r) => r.id),
    ['n'],
  );
  assert.equal(impact.news[0].reads, 7);
  assert.deepEqual(impact.feed.likes, { sum: 0, samples: 1 });
  assert.equal(impact.feed.comments, null);
  assert.ok(!JSON.stringify(impact).includes('não exibir'));
  const html = impactPage({ ...period, impact, timeline: [], total: 1, views: { total: 7 } });
  assert.match(html, /Assunto &lt;teste&gt;/);
  assert.doesNotMatch(html, /comentários/);
  assert.equal(impactSummary(db, period, { content: false }).news.length, 0);
  assert.equal(impactSummary(db, { ...period, to: '2026-11' }, features).feed, null);
});
