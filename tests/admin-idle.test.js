import { test } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { openDatabase } from '../server/db.js';
import { createAdminApp } from '../server/app.js';
import { hash, passwordHash } from '../server/security.js';
import { saveOwnerProfile } from '../server/modules/owner-profile.js';
test('inatividade é persistida, não renovada por leituras e não pode ser ressuscitada; perfil valida opções', async () => {
  const db = openDatabase(':memory:');
  db.prepare('INSERT INTO admin_users VALUES(?,?,?)').run(
    'owner',
    'Admin',
    await passwordHash('TestIdleOnly'),
  );
  const server = createAdminApp(db).listen(0, '127.0.0.1');
  await once(server, 'listening');
  const url = `http://127.0.0.1:${server.address().port}`;
  try {
    const login = await fetch(url + '/api/admin/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password: 'TestIdleOnly' }),
    });
    assert.equal(login.status, 200);
    const data = await login.json();
    assert.equal(data.idleMinutes, 15);
    const cookie = login.headers.get('set-cookie').split(';')[0],
      tokenHash = hash(cookie.split('=')[1]);
    const headers = {
      Cookie: cookie,
      'X-CSRF-Token': data.csrf,
      'Content-Type': 'application/json',
    };
    const old = Date.now() - 14 * 60000;
    db.prepare('UPDATE admin_session_activity SET last_activity=?').run(old);
    assert.equal((await fetch(url + '/api/admin/profile', { headers })).status, 200);
    assert.equal(
      db.prepare('SELECT last_activity FROM admin_session_activity').get().last_activity,
      old,
    );
    assert.equal(
      (
        await fetch(url + '/api/admin/auth/activity', {
          method: 'POST',
          headers: { Cookie: cookie, 'Content-Type': 'application/json' },
          body: '{}',
        })
      ).status,
      403,
    );
    assert.equal(
      db.prepare('SELECT last_activity FROM admin_session_activity').get().last_activity,
      old,
    );
    assert.equal(
      (await fetch(url + '/api/admin/auth/activity', { method: 'POST', headers, body: '{}' }))
        .status,
      200,
    );
    assert.ok(
      db.prepare('SELECT last_activity FROM admin_session_activity').get().last_activity > old,
    );
    const user = { id: 'owner', name: 'Admin' };
    for (const n of [5, 15, 30, 60])
      assert.equal(
        saveOwnerProfile(db, user, { name: 'Admin', avatar: '', idleMinutes: n }).idleMinutes,
        n,
      );
    for (const n of [0, 1, 16, 120])
      assert.throws(() =>
        saveOwnerProfile(db, user, { name: 'Admin', avatar: '', idleMinutes: n }),
      );
    saveOwnerProfile(db, user, { name: 'Admin', avatar: '', idleMinutes: 5 });
    db.prepare('UPDATE admin_session_activity SET last_activity=?').run(Date.now() - 5 * 60000 - 1);
    const expired = await fetch(url + '/api/admin/auth/activity', {
      method: 'POST',
      headers,
      body: '{}',
    });
    assert.equal(expired.status, 403);
    assert.equal((await expired.json()).code, 'SESSION_EXPIRED');
    assert.equal(
      db.prepare('SELECT token FROM admin_sessions WHERE token=?').get(tokenHash),
      undefined,
    );
    assert.equal(db.prepare('SELECT COUNT(*) n FROM admin_session_activity').get().n, 0);
    assert.equal(
      (await (await fetch(url + '/api/admin/auth/session', { headers })).json()).user,
      null,
    );
  } finally {
    await new Promise((r) => server.close(r));
    db.close();
  }
});
