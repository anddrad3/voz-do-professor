import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, rm, access } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openDatabase } from '../server/db.js';
import { activateInstagram, postCaption } from '../server/modules/instagram-store.js';
import { createInstagram } from '../server/modules/instagram.js';
import { createMeta } from '../server/modules/instagram-meta.js';
import { reelScenes, reelPhotoPaths, REEL_SECONDS } from '../server/modules/instagram-reel.js';
import { reelStorageAvailable } from '../server/modules/instagram-reel-policy.js';
const photo = (n) => ({
  file: String(n).repeat(64) + '.jpg',
  author: 'Test Author',
  license: 'CC0 1.0',
  sourceUrl: `https://commons.wikimedia.org/wiki/File:Books_${n}.jpg`,
});
const record = {
  id: 'new',
  type: 'Notícia',
  title: 'Educação em pauta',
  summary: 'A notícia reúne informações importantes sobre a educação pública.',
  sourceName: 'Agência Brasil',
  sourceUrl: 'https://agenciabrasil.ebc.com.br/educacao/noticia/new',
  automatic: true,
};
test('Reel uses complete text, three distinct local photos, 24 seconds and credited caption', () => {
  const r = { ...record, reelImages: [photo(1), photo(2), photo(3)], instagramFormat: 'reel' };
  assert.equal(
    reelScenes(r).reduce((sum, s) => sum + s.seconds, 0),
    REEL_SECONDS,
  );
  assert.equal(REEL_SECONDS <= 30, true);
  assert.equal(new Set(reelPhotoPaths(r)).size, 3);
  assert.throws(
    () => reelPhotoPaths({ ...r, reelImages: [photo(1), photo(1), photo(3)] }),
    /repetida/,
  );
  assert.throws(
    () =>
      reelPhotoPaths({
        ...r,
        reelImages: [{ ...photo(1), file: '../../private' }, photo(2), photo(3)],
      }),
    /autorizada/,
  );
  for (const p of r.reelImages) assert.ok(postCaption(r).includes(p.sourceUrl));
  assert.match(postCaption(r), /The Measured Truth/);
});
test('Meta Reel request uses video_url and REELS, not image fields', async () => {
  let body;
  const meta = createMeta({
    token: 'test-only',
    userId: '123',
    fetcher: async (url, options) => {
      body = Object.fromEntries(new URLSearchParams(options.body));
      return new Response(JSON.stringify({ id: '456' }));
    },
  });
  await meta.createReel('https://example.org/video.mp4', 'Caption');
  assert.equal(body.media_type, 'REELS');
  assert.equal(body.video_url, 'https://example.org/video.mp4');
  assert.equal(body.image_url, undefined);
  assert.equal(body.alt_text, undefined);
});
test('Reel queue reserves once per day and never resends an ambiguous publish', async () => {
  const env = { ...process.env },
    dir = await mkdtemp(join(tmpdir(), 'voz-reel-')),
    db = openDatabase(':memory:');
  try {
    Object.assign(process.env, {
      INSTAGRAM_REELS_ENABLED: 'true',
      INSTAGRAM_FREE_IMAGES: 'true',
      INSTAGRAM_MEDIA_PATH: dir,
      INSTAGRAM_FFMPEG_PATH: join(dir, 'binary'),
      INSTAGRAM_REEL_AUDIO: join(dir, 'audio'),
      AUTO_SYNC: 'false',
      PUBLIC_ORIGIN: 'https://example.org',
    });
    await writeFile(process.env.INSTAGRAM_FFMPEG_PATH, 'fixture');
    await writeFile(process.env.INSTAGRAM_REEL_AUDIO, 'fixture');
    activateInstagram(db, { mode: 'api' });
    db.prepare('INSERT INTO records(id,kind,data,status,updated_at) VALUES(?,?,?,?,?)').run(
      record.id,
      'content',
      JSON.stringify(record),
      'published',
      '2026-12-10',
    );
    let publish = 0,
      creates = 0,
      at = Date.parse('2026-12-10T15:00:00Z');
    const meta = {
      configured: true,
      account: async () => ({ username: 'voz.professor', account_type: 'CREATOR' }),
      limit: async () => ({ data: [{ quota_usage: 0, config: { quota_total: 100 } }] }),
      create: async () => {
        throw Error('Wrong photo endpoint');
      },
      createReel: async () => {
        creates++;
        return { id: '123' };
      },
      status: async () => ({ status_code: 'FINISHED' }),
      publish: async () => {
        publish++;
        throw Object.assign(Error('Ambiguous'), { ambiguous: true });
      },
    };
    const engine = createInstagram(db, {
      meta,
      clock: () => at,
      freeImage: async (r, { exclude }) =>
        [photo(1), photo(2), photo(3)].find((p) => !exclude.has(p.file)),
      renderImage: async (r, path) => {
        assert.equal(r.instagramFormat, 'reel');
        await writeFile(path, 'mp4 fixture');
      },
    });
    await engine.tick();
    const row = db.prepare('SELECT * FROM instagram_queue').get();
    assert.equal(row.status, 'uncertain');
    assert.equal(JSON.parse(row.payload).reelImages.length, 3);
    assert.match(row.asset, /\.mp4$/);
    at += 120000;
    await engine.tick();
    assert.equal(creates, 1);
    assert.equal(publish, 1);
  } finally {
    process.env = env;
    db.close();
    await rm(dir, { recursive: true, force: true });
  }
});
test('retention removes only confirmed local videos older than 30 days', async () => {
  const db = openDatabase(':memory:'),
    dir = await mkdtemp(join(tmpdir(), 'voz-reel-retention-'));
  try {
    for (const [i, status] of [
      [1, 'published'],
      [2, 'uncertain'],
    ]) {
      const file = String(i).repeat(64) + '.mp4';
      await writeFile(join(dir, file), 'test');
      db.prepare(
        'INSERT INTO instagram_queue(id,record_id,source_key,publication_seq,payload,status,asset,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?)',
      ).run(String(i), String(i), String(i), i, '{}', status, file, '2026-01-01', '2026-01-01');
    }
    await reelStorageAvailable(db, dir, Date.parse('2026-12-10'));
    assert.equal(db.prepare("SELECT asset FROM instagram_queue WHERE id='1'").get().asset, null);
    await access(join(dir, '2'.repeat(64) + '.mp4'));
    assert.equal(
      db.prepare("SELECT status FROM instagram_queue WHERE id='1'").get().status,
      'published',
    );
  } finally {
    db.close();
    await rm(dir, { recursive: true, force: true });
  }
});
