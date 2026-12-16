import { test } from 'node:test';
import assert from 'node:assert/strict';
import { backup } from 'node:sqlite';
import { generateKeyPairSync, randomUUID } from 'node:crypto';
import { gzipSync, gunzipSync } from 'node:zlib';
import {
  mkdtempSync,
  readFileSync,
  writeFileSync,
  unlinkSync,
  rmdirSync,
  readdirSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openDatabase } from '../server/db.js';
import { encryptBackup, decryptBackup } from '../server/modules/backup-crypto.js';
import { memberVault } from '../server/modules/member-store.js';
import {
  createPrivateVault,
  unlockPrivateVault,
  sealPrivate,
  openPrivate,
} from '../shared/private-vault.js';
import { token } from '../server/security.js';
test('restauração de snapshot cifrado preserva cofre e mantém dados posteriores no banco original', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'voz-japonesa-')),
    db = openDatabase(':memory:');
  let other;
  t.after(() => {
    db.close();
    other?.close();
    for (const n of readdirSync(dir)) unlinkSync(join(dir, n));
    rmdirSync(dir);
  });
  const id = randomUUID(),
    item = randomUUID(),
    phrase = token(),
    pair = await createPrivateVault(phrase),
    ctx = 'member:' + id + ':item:' + item;
  db.prepare(
    'INSERT INTO members(id,username,password,created_at,public_key,key_backup,recovery_hash) VALUES (?,?,?,?,?,?,?)',
  ).run(id, 'usuario', token(), Date.now(), pair.publicKey, JSON.stringify(pair.backup), token());
  const before = { favorites: ['A'] };
  memberVault(db, id).put(item, await sealPrivate(before, pair.publicKey, ctx), 0);
  const snapshot = join(dir, 'snapshot.sqlite');
  await backup(db, snapshot);
  const keys = generateKeyPairSync('x25519', {
    publicKeyEncoding: { format: 'pem', type: 'spki' },
    privateKeyEncoding: { format: 'pem', type: 'pkcs8' },
  });
  const sealed = encryptBackup(gzipSync(readFileSync(snapshot)), keys.publicKey);
  memberVault(db, id).put(item, await sealPrivate({ favorites: ['B'] }, pair.publicKey, ctx), 1);
  const restored = join(dir, 'restored.sqlite');
  writeFileSync(restored, gunzipSync(decryptBackup(sealed, keys.privateKey)), { flag: 'wx' });
  other = openDatabase(restored);
  assert.equal(other.prepare('PRAGMA integrity_check').get().integrity_check, 'ok');
  assert.deepEqual(other.prepare('PRAGMA foreign_key_check').all(), []);
  const recovered = other.prepare('SELECT public_key,key_backup FROM members WHERE id=?').get(id);
  const key = await unlockPrivateVault(
    recovered.public_key,
    JSON.parse(recovered.key_backup),
    phrase,
  );
  const read = (d) => openPrivate(JSON.parse(memberVault(d, id).get(item).envelope), key, ctx);
  assert.deepEqual(await read(other), before);
  assert.deepEqual(await read(db), { favorites: ['B'] });
});
