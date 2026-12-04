import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { openDatabase } from '../server/db.js';
import { createAdminApp, createApp } from '../server/app.js';
import { passwordHash } from '../server/security.js';
import { runGenie } from '../src/modules/visual-effects/genie.js';
test('Genie respects reduced motion and cancels prior transition before starting a new one', () => {
  const original = {
    matchMedia: globalThis.matchMedia,
    document: globalThis.document,
    innerHeight: globalThis.innerHeight,
  };
  let cancelled = 0,
    started = 0,
    frames;
  const root = {
    animate: (f) => {
      started++;
      frames = f;
      return { finished: Promise.resolve() };
    },
    getAnimations: () => [{ cancel: () => cancelled++ }],
    getBoundingClientRect: () => ({ width: 390, height: 800, left: 0, top: 80 }),
  };
  try {
    globalThis.matchMedia = () => ({ matches: true });
    assert.equal(runGenie(root, true), null);
    assert.equal(started, 0);
    globalThis.matchMedia = () => ({ matches: false });
    globalThis.document = { querySelector: () => null };
    globalThis.innerHeight = 844;
    runGenie(root, true);
    assert.equal(cancelled, 1);
    assert.equal(frames[0].opacity, 0);
    assert.equal(frames.at(-1).opacity, 1);
    assert.equal(frames.at(-1).transform, 'translateY(0) scale(1,1) skewX(0deg)');
    runGenie(root, false, -1);
    assert.equal(cancelled, 2);
    assert.equal(frames.at(-1).opacity, 0);
  } finally {
    for (const [k, v] of Object.entries(original)) {
      if (v === undefined) delete globalThis[k];
      else globalThis[k] = v;
    }
  }
});
test('Private news photographs require owner session and a referenced safe filename', async () => {
  const saved = { ...process.env },
    dir = await mkdtemp(join(tmpdir(), 'voz-private-media-')),
    db = openDatabase(':memory:');
  let admin, publicServer;
  try {
    process.env.MEDIA_PATH = dir;
    process.env.BASE_PATH = '';
    process.env.ADMIN_ORIGIN = 'http://localhost';
    process.env.ADMIN_HTTPS = 'false';
    process.env.ADMIN_WEB_ENABLED = 'false';
    const file = 'a'.repeat(40) + '.jpg';
    await writeFile(join(dir, file), 'fixture-photo');
    db.prepare('INSERT INTO admin_users VALUES(?,?,?)').run(
      'owner',
      'Owner',
      await passwordHash('Preview-test-password-123'),
    );
    db.prepare('INSERT INTO records(id,kind,data,status,updated_at) VALUES(?,?,?,?,?)').run(
      'draft',
      'content',
      JSON.stringify({ image: file }),
      'draft',
      new Date().toISOString(),
    );
    admin = createAdminApp(db).listen(0, '127.0.0.1');
    publicServer = createApp(db).listen(0, '127.0.0.1');
    await Promise.all([once(admin, 'listening'), once(publicServer, 'listening')]);
    const base = 'http://127.0.0.1:' + admin.address().port;
    assert.equal((await fetch(base + '/api/admin/media/' + file)).status, 403);
    assert.equal(
      (await fetch('http://127.0.0.1:' + publicServer.address().port + '/media/' + file)).status,
      404,
    );
    const login = await fetch(base + '/api/admin/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: 'http://localhost' },
      body: JSON.stringify({ password: 'Preview-test-password-123' }),
    });
    assert.equal(login.status, 200);
    const cookie = login.headers.get('set-cookie');
    const photo = await fetch(base + '/api/admin/media/' + file, { headers: { Cookie: cookie } });
    assert.equal(photo.status, 200);
    assert.equal(photo.headers.get('cache-control'), 'no-store');
    assert.equal(await photo.text(), 'fixture-photo');
    for (const name of ['b'.repeat(40) + '.jpg', 'environment.env', 'a'.repeat(40) + '.svg'])
      assert.equal(
        (await fetch(base + '/api/admin/media/' + name, { headers: { Cookie: cookie } })).status,
        404,
      );
  } finally {
    await Promise.all(
      [admin, publicServer].filter(Boolean).map((s) => new Promise((r) => s.close(r))),
    );
    db.close();
    process.env = saved;
    await rm(dir, { recursive: true, force: true });
  }
});
