import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { mkdtempSync, rmSync, readFileSync, writeFileSync } from 'node:fs';
import { generateKeyPairSync } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { encryptBackup, decryptBackup } from '../server/modules/backup-crypto.js';
import { respond, seal } from '../hosting/plan-m/hold.mjs';

test('A pausa impede gravações e não encaminha formulários, APIs ou parâmetros', () => {
  const check = (url, method, ready) => {
    const response = {
      setHeader() {},
      writeHead(status, headers) {
        this.status = status;
        this.headers = headers;
      },
      end() {},
    };
    respond({ url, method }, response, ready);
    return response;
  };
  assert.equal(check('/', 'GET', false).status, 503);
  assert.equal(
    check('/voz-do-professor/painel?omit=1', 'GET', true).headers.Location,
    'https://vozdoprofessor.com.br/painel',
  );
  for (const path of ['/api/health', '//example.org', '/voz-do-professor/api/admin/profile'])
    assert.equal(check(path, 'GET', true).status, 503);
  assert.equal(check('/', 'POST', true).status, 503);
});

test('A captura preserva o banco sintético completo e recusa publicação em curso', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'vdp-hold-'));
  const file = join(dir, 'original.db'),
    copy = join(dir, 'copy.db'),
    target = join(dir, 'final.enc');
  const { publicKey, privateKey } = generateKeyPairSync('x25519');
  const pub = publicKey.export({ type: 'spki', format: 'pem' });
  const db = new DatabaseSync(file);
  try {
    db.exec(
      "PRAGMA journal_mode=WAL; CREATE TABLE instagram_queue(status); CREATE TABLE ai_daily_runs(status); INSERT INTO instagram_queue VALUES('publishing')",
    );
    await assert.rejects(seal(file, target, pub, encryptBackup));
    db.exec("UPDATE instagram_queue SET status='uncertain'");
    await seal(file, target, pub, encryptBackup);
    await assert.rejects(seal(file, target, pub, encryptBackup));
    writeFileSync(
      copy,
      gunzipSync(
        decryptBackup(readFileSync(target), privateKey.export({ type: 'pkcs8', format: 'pem' })),
      ),
    );
    const snapshot = new DatabaseSync(copy, { readOnly: true });
    try {
      assert.equal(
        snapshot.prepare('SELECT status FROM instagram_queue').get().status,
        'uncertain',
      );
      assert.equal(snapshot.prepare('PRAGMA integrity_check').get().integrity_check, 'ok');
    } finally {
      snapshot.close();
    }
  } finally {
    db.close();
    rmSync(dir, { recursive: true, force: true });
  }
});
