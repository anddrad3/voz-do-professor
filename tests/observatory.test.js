import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { openDatabase } from '../server/db.js';
import { createApp } from '../server/app.js';
import { saveRecord, publishRecord, recordSchemas } from '../server/domain.js';
import { STORY_CATEGORIES } from '../shared/story-categories.js';
import { TERMS_VERSION } from '../shared/terms.js';
import { statistics } from '../server/modules/statistics.js';
import { recordViews } from '../server/modules/views.js';
import { createDailyAI } from '../server/modules/daily-ai.js';
import { createProfileSync, instagramCdnUrl } from '../server/modules/instagram-profile.js';
import { postCaption } from '../server/modules/instagram-store.js';
import { postSvg, subtitle } from '../server/modules/instagram-image.js';

test('50 categorias editoriais validadas; contagem exclui relatos não publicados', () => {
  assert.equal(STORY_CATEGORIES.length, 50);
  assert.equal(new Set(STORY_CATEGORIES).size, 50);
  assert.throws(() =>
    recordSchemas.story.parse({ title: 'Relato', consent: true, categories: ['inexistente'] }),
  );
  assert.throws(() =>
    recordSchemas.story.parse({
      title: 'Relato',
      consent: true,
      categories: STORY_CATEGORIES.slice(0, 6),
    }),
  );
  const db = openDatabase(':memory:');
  const r = saveRecord(
    db,
    'story',
    {
      title: 'Relato autorizado',
      consent: true,
      categories: ['Saúde mental', 'Acolhimento emocional'],
    },
    'owner',
  );
  assert.deepEqual(statistics(db).storyCategories, []);
  publishRecord(db, r.id, 'owner');
  assert.equal(statistics(db).storyCategories.length, 2);
  db.close();
});
test('visualizações: origem, consentimento, rascunhos e dados extras são recusados', async () => {
  const db = openDatabase(':memory:');
  const r = saveRecord(db, 'story', { title: 'Relato público', consent: true }, 'owner');
  const server = createApp(db).listen(0, '127.0.0.1');
  await once(server, 'listening');
  const base = `http://127.0.0.1:${server.address().port}`;
  const body = { page: 'detalhe', recordId: r.id, consentVersion: TERMS_VERSION };
  const post = (b, origin = 'http://127.0.0.1:3000') =>
    fetch(base + '/api/views', {
      method: 'POST',
      headers: { Origin: origin, 'Content-Type': 'application/json' },
      body: JSON.stringify(b),
    });
  try {
    assert.equal((await post(body)).status, 404);
    publishRecord(db, r.id, 'owner');
    assert.equal((await post(body, 'https://evil.example')).status, 403);
    assert.equal((await post({ ...body, email: 'private@example.com' })).status, 400);
    assert.equal((await post({ ...body, consentVersion: 'old' })).status, 400);
    assert.equal((await post(body)).status, 200);
    assert.equal(recordViews(db, r.id), 1);
    assert.equal((await (await fetch(base + '/api/views/' + r.id)).json()).views, 1);
    assert.equal(statistics(db).views.total, 1);
    assert.deepEqual(
      db
        .prepare('PRAGMA table_info(page_views)')
        .all()
        .map((x) => x.name),
      ['day', 'page', 'record_id', 'total'],
    );
    db.prepare("UPDATE records SET status='archived' WHERE id=?").run(r.id);
    assert.equal((await post(body)).status, 404);
    assert.equal((await fetch(base + '/api/views/' + r.id)).status, 404);
  } finally {
    server.close();
    server.closeAllConnections();
    db.close();
  }
});
test('rotina com falha recupera após três horas e para após três tentativas', async () => {
  const db = openDatabase(':memory:');
  let at = Date.parse('2026-12-02T11:00Z'),
    calls = 0;
  const ai = {
    status: () => ({ enabled: true }),
    generate: async () => {
      calls++;
      throw Error('indisponível');
    },
  };
  const daily = createDailyAI(db, ai, {
    clock: () => at,
    fetcher: async () => new Response('', { status: 503 }),
  });
  assert.equal((await daily.run()).failed, true);
  assert.equal((await daily.run()).skipped, true);
  at += 3 * 3600000;
  assert.equal((await daily.run()).failed, true);
  at += 3 * 3600000;
  assert.equal((await daily.run()).failed, true);
  at += 3 * 3600000;
  assert.equal((await daily.run()).skipped, true);
  assert.equal(calls, 3);
  const summary = JSON.parse(db.prepare('SELECT summary FROM ai_daily_runs').get().summary);
  assert.equal(summary.attempts, 3);
  assert.equal(summary.phase, 'ai');
  db.close();
});
test('perfil Meta em cache não repete consultas; falha preserva última leitura', async () => {
  const db = openDatabase(':memory:');
  let at = 0,
    calls = 0,
    fail = false;
  const sync = createProfileSync(
    db,
    {
      configured: true,
      profile: async () => {
        calls++;
        if (fail) throw Error();
        return { username: 'voz.professor', followers_count: 20 };
      },
      feed: async () => ({ data: [{ id: '123', caption: 'Oficial' }] }),
    },
    () => at,
  );
  await Promise.all([sync.refresh(), sync.refresh()]);
  assert.equal(calls, 1);
  assert.equal(sync.snapshot().posts.length, 1);
  await sync.refresh();
  assert.equal(calls, 1);
  at += 16 * 60000;
  fail = true;
  await sync.refresh();
  assert.equal(calls, 2);
  assert.equal(sync.snapshot().profile.followers_count, 20);
  assert.ok(sync.snapshot().error);
  for (const u of [
    'http://s.cdninstagram.com/a',
    'https://localhost/a',
    'https://cdninstagram.com.evil.test/a',
    'https://evil.test/a',
    'https://u:p@s.cdninstagram.com/a',
  ])
    assert.equal(instagramCdnUrl(u), null);
  assert.ok(instagramCdnUrl('https://s.cdninstagram.com/a.jpg'));
  db.close();
});
test('legenda preserva links e limite; imagem com foto inclui subtítulo', () => {
  const r = {
    id: 'abc',
    title: 'Novas notícias da educação',
    type: 'Notícia',
    summary: 'Um resumo importante para professores. ' + 'Informação complementar. '.repeat(300),
    sourceName: 'Agência Brasil',
    sourceUrl: 'https://agenciabrasil.ebc.com.br/educacao/noticia/exemplo',
    image: 'abc.jpg',
    imageCredit: 'EBC',
  };
  const caption = postCaption(r);
  assert.ok([...caption].length <= 2200);
  assert.ok(caption.includes('#/detalhe/abc'));
  assert.ok(caption.includes(r.sourceUrl));
  assert.equal(subtitle(r), 'Um resumo importante para professores.');
  assert.ok(postSvg(r, { height: 200 }, true).includes(subtitle(r)));
});
