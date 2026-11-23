import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createInstagramCredentials } from '../server/modules/instagram-credentials.js';
import { createMeta } from '../server/modules/instagram-meta.js';

const DAY = 86400000,
  token = 'test_private_token_old_123456789',
  renewed = 'test_private_token_new_123456789';
function fixture(t) {
  const dir = mkdtempSync(join(tmpdir(), 'instagram-secret-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return join(dir, 'private.json');
}
test('renovação persiste o novo token, atualiza o cliente sem reinício e não expõe segredo no estado', async (t) => {
  const path = fixture(t);
  let at = 100 * DAY,
    refreshCalls = 0;
  const credentials = createInstagramCredentials({
    path,
    clock: () => at,
    fetcher: async (url) => {
      refreshCalls++;
      assert.equal(url.origin, 'https://graph.instagram.com');
      assert.equal(url.searchParams.get('access_token'), token);
      return Response.json({ access_token: renewed, expires_in: 60 * 86400 });
    },
  });
  credentials.install({ token, userId: '123', expiresIn: 60 * 86400 });
  assert.equal(await credentials.refresh(), false);
  at += 54 * DAY;
  assert.equal(await credentials.refresh(), true);
  assert.equal(refreshCalls, 1);
  const loaded = createInstagramCredentials({ path, clock: () => at });
  assert.equal(loaded.get().token, renewed);
  assert.ok(!JSON.stringify(loaded.status()).includes(renewed));
  const meta = createMeta({
    credentials,
    fetcher: async (url, options) => {
      assert.equal(options.headers.Authorization, `Bearer ${renewed}`);
      assert.ok(url.includes('/123?fields='));
      return Response.json({ username: 'voz.professor' });
    },
  });
  assert.equal(meta.configured, true);
  await meta.account();
  at += 61 * DAY;
  assert.equal(meta.configured, false);
  await assert.rejects(meta.account());
});
test('falha na renovação não apaga token válido e o intervalo persiste após reinício', async (t) => {
  const path = fixture(t);
  let at = 100 * DAY,
    calls = 0;
  const options = {
    path,
    clock: () => at,
    fetcher: async () => {
      calls++;
      throw new Error(token);
    },
  };
  const credentials = createInstagramCredentials(options);
  credentials.install({ token, userId: '123', expiresIn: 60 * 86400 });
  at += 54 * DAY;
  assert.equal(await credentials.refresh(), false);
  assert.equal(credentials.get().token, token);
  assert.equal(credentials.status().state, 'refresh-failed');
  const restarted = createInstagramCredentials(options);
  assert.equal(await restarted.refresh(), false);
  assert.equal(calls, 1);
  assert.ok(!JSON.stringify(restarted.status()).includes(token));
  at += 7 * DAY;
  assert.equal(restarted.get(), null);
  assert.equal(await restarted.refresh(), false);
  assert.equal(restarted.status().state, 'expired');
});
test('arquivo corrompido falha fechado e token expirado não dispara chamadas', async (t) => {
  const path = fixture(t);
  writeFileSync(path, '{invalid');
  const credentials = createInstagramCredentials({
    path,
    fetcher: () => {
      throw new Error('Não chamar');
    },
  });
  assert.equal(credentials.status().state, 'invalid');
  assert.equal(credentials.get(), null);
  assert.equal(await credentials.refresh(), false);
  assert.throws(() => credentials.install({ token: 'bad', userId: '123', expiresIn: 60 * 86400 }));
  assert.equal(readFileSync(path, 'utf8'), '{invalid');
});
