import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';
import { openDatabase } from '../server/db.js';
import {
  activateInstagram,
  pauseInstagram,
  enqueueNew,
  instagramSettings,
  postCaption,
} from '../server/modules/instagram-store.js';
import { createInstagram } from '../server/modules/instagram.js';
import { renderPost } from '../server/modules/instagram-image.js';
import { postSvg } from '../server/modules/instagram-image.js';
import { cleanMetrics } from '../server/modules/instagram-metrics.js';
import { catalogPage } from '../server/modules/catalog.js';
import { deploymentInfo } from '../server/modules/releases.js';
import { PLATFORM_VERSION } from '../shared/releases.js';
import { reserveRequest, monthlySpending } from '../server/modules/gemini.js';
const fixture = (id, other = {}) => ({
  id,
  title: 'Educação e valorização docente com referência original',
  type: 'Notícia',
  sourceName: 'Agência Brasil',
  sourceUrl: 'https://agenciabrasil.ebc.com.br/educacao/noticia/' + id,
  summary: 'Informação editorial fornecida pela fonte pública, com resumo para professores.',
  automatic: true,
  sourceDate: '2026-11-22',
  ...other,
});
function put(db, id, status = 'published', extra = {}) {
  db.prepare('INSERT INTO records(id,kind,data,status,updated_at) VALUES(?,?,?,?,?)').run(
    id,
    'content',
    JSON.stringify(fixture(id, extra)),
    status,
    '2026-01-01T00:00:00.000Z',
  );
}
test('Instagram: histórico imutável, rascunho elegível, reativação e duplicatas', () => {
  const db = openDatabase(':memory:');
  for (let i = 0; i < 161; i++) put(db, 'old' + i);
  put(db, 'draft', 'draft');
  const initial = activateInstagram(db);
  assert.equal(db.prepare('SELECT COUNT(*) n FROM instagram_history').get().n, 161);
  assert.equal(enqueueNew(db), 0);
  db.prepare("UPDATE records SET updated_at='2099-01-01',status='published' WHERE id='old0'").run();
  assert.equal(enqueueNew(db), 0);
  db.prepare("UPDATE records SET status='published' WHERE id='draft'").run();
  put(db, 'new', 'published', {
    image: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa.jpg',
    imageCredit: 'Equipe editorial',
  });
  assert.equal(enqueueNew(db), 2);
  assert.equal(enqueueNew(db), 0);
  pauseInstagram(db);
  put(db, 'later');
  activateInstagram(db);
  assert.equal(instagramSettings(db).boundary, initial.boundary);
  assert.equal(enqueueNew(db), 1);
  put(db, 'duplicate', 'published', { sourceUrl: fixture('old0').sourceUrl });
  assert.equal(enqueueNew(db), 0);
  db.prepare("DELETE FROM records WHERE id='old0'").run();
  put(db, 'old0');
  assert.equal(enqueueNew(db), 0);
  db.close();
});
test('Instagram não gera publicação sem foto autorizada', async () => {
  const db = openDatabase(':memory:');
  const saved = { ...process.env };
  try {
    activateInstagram(db, { mode: 'api' });
    put(db, 'no-photo');
    process.env.AUTO_SYNC = 'false';
    process.env.INSTAGRAM_FREE_IMAGES = 'false';
    process.env.INSTAGRAM_REELS_ENABLED = 'false';
    let rendered = false;
    await createInstagram(db, {
      meta: { configured: true },
      clock: () => Date.parse('2027-01-01T14:00:00Z'),
      renderImage: () => {
        rendered = true;
      },
    }).tick();
    assert.equal(rendered, false);
    assert.equal(db.prepare('SELECT status FROM instagram_queue').get().status, 'review');
  } finally {
    db.close();
    process.env = saved;
  }
});
test('Instagram: timeout após envio não provoca segundo POST', async (t) => {
  // A fila, o publicador e a resposta simulada da Meta usam a mesma linha do tempo.
  const sentAt = '2027-01-01T14:00:00Z';
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse(sentAt) });
  const db = openDatabase(':memory:');
  activateInstagram(db, { mode: 'api' });
  put(db, 'new', 'published', {
    image: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa.jpg',
    imageCredit: 'Equipe editorial',
  });
  const dir = mkdtempSync(join(tmpdir(), 'voz-ig-')),
    saved = { ...process.env };
  process.env.INSTAGRAM_MEDIA_PATH = dir;
  process.env.AUTO_SYNC = 'false';
  process.env.PUBLIC_ORIGIN = 'https://example.org';
  let calls = 0;
  const meta = {
    configured: true,
    account: async () => ({ username: 'voz.professor', account_type: 'BUSINESS' }),
    limit: async () => ({ data: [{ quota_usage: 0, config: { quota_total: 100 } }] }),
    create: async () => ({ id: '123' }),
    status: async () => ({ status_code: calls ? 'PUBLISHED' : 'FINISHED' }),
    publish: async () => {
      calls++;
      throw Object.assign(new Error('Conexão encerrada'), { ambiguous: true });
    },
    recent: async () => ({
      data: [
        {
          id: '456',
          caption: postCaption(
            fixture('new', { image: 'a'.repeat(40) + '.jpg', imageCredit: 'Equipe editorial' }),
          ),
          timestamp: sentAt,
          permalink: 'https://www.instagram.com/p/example/',
        },
      ],
    }),
  };
  const runner = createInstagram(db, {
    meta,
    clock: () => Date.now(),
    renderImage: (r, path) => renderPost(r, path, { photoPath: 'public/instagram-profile.jpg' }),
  });
  try {
    await runner.tick();
    assert.equal(calls, 1);
    assert.equal(db.prepare('SELECT status FROM instagram_queue').get().status, 'uncertain');
    t.mock.timers.tick(600000);
    await runner.tick();
    assert.equal(calls, 1);
    assert.equal(db.prepare('SELECT status FROM instagram_queue').get().status, 'published');
  } finally {
    db.close();
    process.env = saved;
    rmSync(dir, { recursive: true, force: true });
  }
});
test('Imagem JPEG vertical e manchete longa sem truncamento', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'voz-image-'));
  try {
    const path = join(dir, 'card.jpg');
    await renderPost(
      fixture('long', {
        title:
          'A formação de professores fortalece as práticas de ensino nas escolas e amplia o debate sobre políticas públicas de educação, a valorização do magistério e as condições de trabalho em diferentes municípios brasileiros',
      }),
      path,
    );
    const meta = await sharp(path).metadata();
    assert.equal(meta.width, 1080);
    assert.equal(meta.height, 1350);
    assert.equal(meta.format, 'jpeg');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
test('Foto integra o card e conserva crédito e origem; imagem ausente impede envio', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'voz-photo-'));
  try {
    const photo = join(dir, 'photo.jpg'),
      out = join(dir, 'post.jpg');
    await sharp({ create: { width: 800, height: 500, channels: 3, background: '#1255ee' } })
      .jpeg()
      .toFile(photo);
    const record = fixture('photo', {
      image: 'a'.repeat(40) + '.jpg',
      imageCredit: 'Foto de teste / Agência Brasil',
    });
    await renderPost(record, out, { photoPath: photo });
    const pixel = await sharp(out)
      .extract({ left: 500, top: 350, width: 1, height: 1 })
      .raw()
      .toBuffer();
    assert.ok(pixel[2] > pixel[0] + 70, 'A foto azul precisa estar visível no post');
    assert.match(postCaption(record), /Foto de teste \/ Agência Brasil/);
    assert.match(postCaption(record), /Origem da foto:/);
    assert.match(postSvg(record, { height: 150 }, true), /Foto de teste/);
    await assert.rejects(() => renderPost(record, out), /Foto ou crédito/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
test('Métricas ausentes são nulas; zero só é exibido quando retornado pela API', () => {
  const m = cleanMetrics({
    data: [
      { name: 'views', values: [{ value: 0 }] },
      { name: 'reach', values: [] },
    ],
  });
  assert.equal(m.views, 0);
  assert.equal(m.reach, null);
  assert.equal(m.shares, null);
});
test('Fila preserva marco após reinício, inclui dez notícias e legislação novas', () => {
  const dir = mkdtempSync(join(tmpdir(), 'voz-restart-'));
  const file = join(dir, 'db.sqlite');
  try {
    let db = openDatabase(file);
    for (let i = 0; i < 160; i++) put(db, 'old' + i);
    activateInstagram(db);
    db.close();
    db = openDatabase(file);
    assert.equal(enqueueNew(db), 0);
    for (let i = 0; i < 10; i++)
      put(db, 'new' + i, 'published', { type: i % 2 ? 'Notícia' : 'Legislação' });
    assert.equal(enqueueNew(db), 10);
    db.close();
    db = openDatabase(file);
    assert.equal(enqueueNew(db), 0);
    assert.equal(db.prepare('SELECT COUNT(*) n FROM instagram_queue').get().n, 10);
    db.close();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
test('Catálogo pagina mil publicações sem excluir registros e aceita acentos nos filtros', () => {
  const db = openDatabase(':memory:');
  for (let i = 0; i < 1000; i++)
    put(db, 'item' + i, 'published', {
      city: i % 2 ? 'Franca' : 'São Paulo',
      state: 'SP',
      level: 'Todos',
    });
  assert.equal(catalogPage(db, {}).items.length, 24);
  const page = catalogPage(db, { city: 'sao paulo', level: 'Ensino Médio', page: 2 });
  assert.equal(page.total, 500);
  assert.equal(page.items.length, 24);
  assert.equal(page.page, 2);
  assert.equal(db.prepare('SELECT COUNT(*) n FROM records').get().n, 1000);
  assert.throws(() => catalogPage(db, { page: '1 OR 1=1' }));
  db.close();
});
test('Manifesto distingue versão desconhecida, divergente e implantação confirmada', () => {
  assert.equal(deploymentInfo({ build: null, deploy: null }).status, 'unknown');
  const build = {
    version: PLATFORM_VERSION,
    commit: 'a'.repeat(40),
    buildId: 'verified-build',
    builtAt: '2026-11-22T12:00:00Z',
    dirty: false,
  };
  assert.equal(
    deploymentInfo({ build, deploy: null, environment: 'production' }).synchronized,
    false,
  );
  const deploy = {
    buildId: build.buildId,
    commit: build.commit,
    deployedAt: '2026-11-22T13:00:00Z',
  };
  assert.equal(deploymentInfo({ build, deploy, environment: 'production' }).synchronized, true);
  assert.equal(
    deploymentInfo({ build, deploy: { ...deploy, commit: 'b'.repeat(40) } }).status,
    'divergent',
  );
});
test('orçamento de 25 reais renova por mês e bloqueia antes da rede', () => {
  const db = openDatabase(':memory:');
  const config = {
    enabled: true,
    key: 'test',
    model: 'gemini-3.5-flash-lite',
    billingMode: 'paid',
    paidConfirmed: true,
    daily: 60,
    reserve: 3,
    perMinute: 6,
    monthlyBudgetBrl: 25,
    accountingBrlPerUsd: 8,
    budgetUsd: 4.5,
    budgetPeriod: 'monthly',
  };
  const november = Date.parse('2026-11-01T04:00:00Z');
  const december = Date.parse('2026-12-01T04:00:00Z');
  for (const start of [november, december]) {
    for (let i = 0; i < 20; i++) reserveRequest(db, config, 'interactive', '', start + i * 61000);
    assert.equal(monthlySpending(db, config, start + 20 * 61000).estimatedBrl, 24);
    assert.throws(
      () => reserveRequest(db, config, 'interactive', '', start + 21 * 61000),
      /mensal/,
    );
  }
  assert.equal(db.prepare('SELECT COUNT(*) n FROM ai_usage').get().n, 40);
  assert.equal(
    monthlySpending(db, { ...config, monthlyBudgetBrl: 100 }, december + 22 * 61000).budgetBrl,
    25,
  );
  assert.equal(
    monthlySpending(db, { ...config, monthlyBudgetBrl: NaN }, december + 22 * 61000).budgetBrl,
    0,
  );
  db.close();
});

test('Reserva mensal bloqueia antes da rede e preserva teto acumulado após virada do mês', () => {
  const db = openDatabase(':memory:');
  const config = {
    enabled: true,
    key: 'test',
    model: 'gemini-3.5-flash-lite',
    billingMode: 'paid',
    paidConfirmed: true,
    daily: 60,
    reserve: 3,
    perMinute: 6,
    monthlyBudgetBrl: 5,
    accountingBrlPerUsd: 8,
    budgetUsd: 4.5,
  };
  let at = Date.parse('2026-11-22T12:00:00Z');
  for (let i = 0; i < 4; i++) reserveRequest(db, config, 'interactive', '', at + i * 61000);
  assert.throws(() => reserveRequest(db, config, 'interactive', '', at + 300000), /mensal/);
  assert.equal(monthlySpending(db, config, at).estimatedBrl, 4.8);
  reserveRequest(db, config, 'interactive', '', Date.parse('2026-12-01T04:00:00Z'));
  assert.equal(db.prepare('SELECT COUNT(*) n FROM ai_usage').get().n, 5);
  db.close();
});

test('fila prepara JPEG antes da janela sem publicar e agenda posições distintas', async () => {
  const db = openDatabase(':memory:');
  activateInstagram(db, { mode: 'api' });
  put(db, 'first', 'published', {
    image: 'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb.jpg',
    imageCredit: 'Equipe editorial',
  });
  put(db, 'second', 'published', {
    image: 'cccccccccccccccccccccccccccccccccccccccc.jpg',
    imageCredit: 'Equipe editorial',
  });
  const dir = mkdtempSync(join(tmpdir(), 'voz-ig-preview-')),
    saved = { ...process.env };
  process.env.INSTAGRAM_MEDIA_PATH = dir;
  process.env.AUTO_SYNC = 'false';
  process.env.PUBLIC_ORIGIN = 'https://example.org';
  let at = Date.parse('2026-12-03T07:00:00Z'),
    creates = 0,
    publishes = 0;
  const meta = {
    configured: true,
    account: async () => ({ username: 'voz.professor', account_type: 'BUSINESS' }),
    limit: async () => ({ data: [{ quota_usage: 0, config: { quota_total: 100 } }] }),
    create: async () => {
      creates++;
      return { id: '123' };
    },
    status: async () => ({ status_code: 'FINISHED' }),
    publish: async () => {
      publishes++;
      return { id: '456' };
    },
    media: async () => ({ permalink: 'https://www.instagram.com/p/example/' }),
  };
  const runner = createInstagram(db, {
    meta,
    clock: () => at,
    renderImage: (r, path) => renderPost(r, path, { photoPath: 'public/instagram-profile.jpg' }),
  });
  try {
    await runner.tick();
    await runner.tick();
    await runner.tick();
    const queue = db.prepare('SELECT * FROM instagram_queue ORDER BY publication_seq').all();
    assert.equal(creates, 0);
    assert.equal(publishes, 0);
    assert.deepEqual(
      queue.map((q) => q.status),
      ['scheduled', 'scheduled'],
    );
    assert.deepEqual(
      queue.map((q) => q.planned_at),
      ['2026-12-03T13:00:00.000Z', '2026-12-03T13:30:00.000Z'],
    );
    for (const q of queue) {
      assert.equal((await sharp(join(dir, q.asset)).metadata()).format, 'jpeg');
      assert.ok(q.caption.includes('#/detalhe/'));
    }
    at = Date.parse('2026-12-03T13:00Z');
    await runner.tick();
    assert.equal(publishes, 1);
    await runner.tick();
    assert.equal(publishes, 1); // interval still applies to pre-generated cards
  } finally {
    db.close();
    process.env = saved;
    rmSync(dir, { recursive: true, force: true });
  }
});
