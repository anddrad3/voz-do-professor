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

test('unified: host, conta atribuída e revogação persistente sem repetir chamadas', async (t) => {
  const path = fixture(t);
  const credentials = createInstagramCredentials({ path });
  credentials.install({
    token,
    userId: '123',
    mode: 'unified',
    expiresIn: 0,
    businessId: '456',
    configId: '789',
  });
  assert.equal(credentials.status().expiresAt, null);
  assert.equal(await credentials.refresh(), false);
  let calls = 0,
    revoked = false;
  const meta = createMeta({
    credentials,
    fetcher: async (url, options) => {
      calls++;
      assert.equal(new URL(url).origin, 'https://graph.facebook.com');
      assert.equal(options.headers.Authorization, `Bearer ${token}`);
      assert.ok(!url.includes(token));
      return revoked
        ? Response.json({ error: { code: 190, message: token } }, { status: 400 })
        : Response.json({ data: [{ id: '123', username: 'voz.professor' }] });
    },
  });
  assert.equal((await meta.account()).account_type, 'PROFESSIONAL');
  revoked = true;
  await assert.rejects(meta.account(), (e) => !e.message.includes(token));
  const restored = createInstagramCredentials({ path });
  assert.equal(restored.status().state, 'revoked');
  assert.equal(restored.get(), null);
  assert.equal(meta.configured, false);
  await assert.rejects(meta.account());
  assert.equal(calls, 2);
  assert.ok(!JSON.stringify(restored.status()).includes(token));
});

test('unified recusa conta não atribuída e validade permanente sem metadados', async (t) => {
  const credentials = createInstagramCredentials({ path: fixture(t) });
  assert.throws(() => credentials.install({ token, userId: '123', mode: 'unified', expiresIn: 0 }));
  assert.throws(() =>
    credentials.install({ token, userId: '123', mode: 'instagram', expiresIn: 0 }),
  );
  const meta = createMeta({
    token,
    userId: '123',
    mode: 'unified',
    fetcher: async () => Response.json({ data: [{ id: '999', username: 'voz.professor' }] }),
  });
  await assert.rejects(meta.account(), /não atribuída/);
});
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
