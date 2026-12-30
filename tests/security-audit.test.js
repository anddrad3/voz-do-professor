import { accepted } from './accepted.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { generateKeyPairSync } from 'node:crypto';
import sharp from 'sharp';
import { encryptBackup, decryptBackup } from '../server/modules/backup-crypto.js';
import { sanitizeOwnerProfile } from '../server/modules/owner-profile.js';
import { createApp, createAdminApp } from '../server/app.js';
import { openDatabase } from '../server/db.js';
import { saveRecord, publishRecord } from '../server/domain.js';
import { trafficSource } from '../shared/traffic.js';
import { TERMS_VERSION } from '../shared/terms.js';
import { orderedNavigation, moveNavigation } from '../shared/navigation-order.js';
import { formatAiText } from '../shared/ai-text.js';
import { startEncryptedBackups } from '../server/modules/encrypted-backup.js';
import { mkdtempSync, writeFileSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { gunzipSync } from 'node:zlib';
import { DatabaseSync } from 'node:sqlite';

test('backup agendado gera snapshot SQLite recuperável e não deixa cópia temporária aberta', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'voz-recovery-'));
  const old = { key: process.env.BACKUP_RECIPIENT_PATH, dir: process.env.ENCRYPTED_BACKUP_DIR };
  const pair = generateKeyPairSync('x25519');
  process.env.BACKUP_RECIPIENT_PATH = join(dir, 'public.pem');
  process.env.ENCRYPTED_BACKUP_DIR = join(dir, 'sealed');
  writeFileSync(
    process.env.BACKUP_RECIPIENT_PATH,
    pair.publicKey.export({ type: 'spki', format: 'pem' }),
  );
  const db = openDatabase(':memory:');
  db.prepare("INSERT INTO metadata VALUES('recovery-test','verified')").run();
  try {
    const stop = startEncryptedBackups(db);
    await stop();
    assert.deepEqual(readdirSync(join(dir, 'sealed')), ['latest.sqlite.gz.enc']);
    const restored = gunzipSync(
      decryptBackup(
        readFileSync(join(dir, 'sealed', 'latest.sqlite.gz.enc')),
        pair.privateKey.export({ type: 'pkcs8', format: 'pem' }),
      ),
    );
    writeFileSync(join(dir, 'restored.sqlite'), restored);
    const recovered = new DatabaseSync(join(dir, 'restored.sqlite'), { readOnly: true });
    assert.equal(
      recovered.prepare("SELECT value FROM metadata WHERE key='recovery-test'").get().value,
      'verified',
    );
    recovered.close();
    assert.equal(
      JSON.parse(
        db.prepare("SELECT value FROM metadata WHERE key='encrypted-backup-status'").get().value,
      ).status,
      'ok',
    );
  } finally {
    db.close();
    for (const [key, value] of [
      ['BACKUP_RECIPIENT_PATH', old.key],
      ['ENCRYPTED_BACKUP_DIR', old.dir],
    ]) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
    rmSync(dir, { recursive: true, force: true });
  }
});

test('X25519/AES-GCM exige chave correta, detecta adulteração e usa envelope novo', () => {
  const { publicKey, privateKey } = generateKeyPairSync('x25519');
  const pub = publicKey.export({ type: 'spki', format: 'pem' }),
    priv = privateKey.export({ type: 'pkcs8', format: 'pem' });
  const source = Buffer.from('SQLite recovery sentinel');
  const sealed = encryptBackup(source, pub);
  assert.deepEqual(decryptBackup(sealed, priv), source);
  assert.notDeepEqual(sealed, encryptBackup(source, pub));
  const wrong = generateKeyPairSync('x25519').privateKey.export({ type: 'pkcs8', format: 'pem' });
  assert.throws(() => decryptBackup(sealed, wrong));
  const item = JSON.parse(sealed);
  const bytes = Buffer.from(item.data, 'base64');
  bytes[0] ^= 1;
  item.data = bytes.toString('base64');
  assert.throws(() => decryptBackup(Buffer.from(JSON.stringify(item)), priv));
});
test('avatar é decodificado e recodificado; assinatura JPEG falsa e SVG são rejeitados', async () => {
  for (const avatar of ['data:image/jpeg;base64,/9j/2Q==', 'data:image/svg+xml;base64,PHN2Zz4='])
    await assert.rejects(() => sanitizeOwnerProfile({ name: 'Owner', avatar }));
  const bytes = await sharp({
    create: { width: 600, height: 500, channels: 3, background: '#123456' },
  })
    .jpeg()
    .toBuffer();
  const result = await sanitizeOwnerProfile({
    name: 'Owner',
    avatar: 'data:image/jpeg;base64,' + bytes.toString('base64'),
  });
  const image = await sharp(Buffer.from(result.avatar.split(',')[1], 'base64')).metadata();
  assert.equal(image.format, 'jpeg');
  assert.equal(image.width, 512);
  assert.equal(image.exif, undefined);
});
test('BOLA, SQLi, arquivos privados e funções administrativas ficam bloqueados sem sessão', async () => {
  const db = openDatabase(':memory:');
  const draft = saveRecord(
    db,
    'content',
    {
      type: 'Notícia',
      title: 'Private sentinel',
      sourceName: 'Fonte',
      sourceUrl: 'https://example.org',
      sourceDate: '2026-11-29',
    },
    'Owner',
  );
  const pub = saveRecord(
    db,
    'content',
    {
      type: 'Notícia',
      title: 'Public document',
      sourceName: 'Fonte',
      sourceUrl: 'https://example.org',
      sourceDate: '2026-11-29',
    },
    'Owner',
  );
  publishRecord(db, pub.id, 'Owner');
  const publicServer = createApp(db).listen(0, '127.0.0.1'),
    adminServer = createAdminApp(db).listen(0, '127.0.0.1');
  await Promise.all([once(publicServer, 'listening'), once(adminServer, 'listening')]);
  const base = 'http://127.0.0.1:' + publicServer.address().port,
    owner = 'http://127.0.0.1:' + adminServer.address().port;
  try {
    for (const path of [
      '/api/admin/profile',
      '/api/admin/records/content',
      '/api/admin/instagram',
      '/api/admin/changelog',
    ])
      assert.equal((await fetch(owner + path)).status, 403);
    for (const path of [
      '/api/admin/records/' + pub.id + '/publish',
      '/api/admin/instagram/activate',
      '/api/admin/features',
    ])
      assert.equal(
        (
          await fetch(owner + path, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: '{}',
          })
        ).status,
        403,
      );
    for (const path of [
      '/.env',
      '/.git/config',
      '/data/public-v2.sqlite',
      '/server/db.js',
      '/api/orders',
      '/api/payments',
      '/api/coupons',
    ])
      assert.equal((await fetch(base + path)).status, 404);
    const listing = await (await fetch(base + '/api/records/content')).json();
    assert.equal((await fetch(base + '/api/record/' + pub.id)).status, 200);
    assert.equal((await fetch(base + '/api/history/' + draft.id)).status, 404);
    assert.ok(!listing.some((x) => x.id === draft.id));
    for (const id of [draft.id, "' OR 1=1 --", '../../.env']) {
      const r = await fetch(base + '/api/record/' + encodeURIComponent(id));
      assert.equal(r.status, 404);
      assert.ok(!(await r.text()).includes('Private sentinel'));
    }
    assert.ok(db.prepare('SELECT COUNT(*) n FROM records').get().n === 2);
    const headers = (await fetch(base + '/api/health')).headers;
    assert.match(headers.get('content-security-policy'), /script-src 'self'/);
    assert.equal(headers.get('x-content-type-options'), 'nosniff');
    assert.ok(
      !formatAiText('<script>alert(1)</script> [x](javascript:alert(1))').includes('<script>'),
    );
  } finally {
    await Promise.all([
      new Promise((r) => publicServer.close(r)),
      new Promise((r) => adminServer.close(r)),
    ]);
    db.close();
  }
});
test('origem guarda apenas categoria; recusa campos extras, origem cruzada e abuso', async () => {
  assert.equal(trafficSource('https://site.test/?utm_source=ig&fbclid=PRIVATE'), 'Instagram');
  assert.equal(
    trafficSource('https://site.test/', 'https://instagram.com.evil.test/'),
    'Outras referências',
  );
  assert.equal(trafficSource('https://site.test/', 'https://l.instagram.com/'), 'Instagram');
  assert.equal(trafficSource('https://site.test/'), 'Direto ou não identificado');
  const db = openDatabase(':memory:'),
    server = createApp(db).listen(0, '127.0.0.1');
  await once(server, 'listening');
  const url = 'http://127.0.0.1:' + server.address().port + '/api/traffic';
  const Cookie = accepted(db);
  const send = (body, origin = 'http://127.0.0.1:3000') =>
    fetch(url, {
      method: 'POST',
      headers: { Cookie, Origin: origin, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
  try {
    const valid = { source: 'Instagram', consentVersion: TERMS_VERSION };
    assert.equal((await send(valid, 'https://evil.test')).status, 403);
    assert.equal((await send({ ...valid, fbclid: 'PRIVATE' })).status, 400);
    assert.equal((await send({ ...valid, source: "' OR 1=1" })).status, 400);
    assert.equal((await send(valid)).status, 204);
    assert.equal((await send(valid)).status, 204);
    assert.equal((await send(valid)).status, 429);
    const rows = db.prepare('SELECT * FROM traffic_monthly').all();
    assert.equal(rows[0].total, 2);
    assert.deepEqual(Object.keys(rows[0]), ['month', 'source', 'total']);
  } finally {
    await new Promise((r) => server.close(r));
    db.close();
  }
});
test('ordem móvel rejeita itens inexistentes e movimenta sem duplicação', () => {
  const keys = ['a', 'b', 'c', 'd'];
  assert.deepEqual(orderedNavigation(keys, ['c', 'c', 'evil'], ['b']), ['c', 'b', 'a', 'd']);
  assert.deepEqual(moveNavigation(keys, 'a', 'c'), ['b', 'c', 'a', 'd']);
  assert.deepEqual(moveNavigation(keys, 'd', 'a'), ['d', 'a', 'b', 'c']);
});
