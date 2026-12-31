import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { randomBytes } from 'node:crypto';
import { openDatabase } from '../server/db.js';
import {
  screenComment,
  loadSpace,
  writeSpace,
  participationAdmin,
  participationMember,
  commentPublic,
} from '../server/modules/participation.js';
import { createFreeImageSource } from '../server/modules/instagram-free-images.js';
import express from 'express';
import { once } from 'node:events';
test('sala separada por conta, salvos, moderação e retirada', async (t) => {
  const db = openDatabase(':memory:'),
    dir = mkdtempSync(join(tmpdir(), 'portal6-'));
  const old = process.env.MEMBER_MFA_KEY_PATH;
  process.env.MEMBER_MFA_KEY_PATH = join(dir, 'key');
  writeFileSync(process.env.MEMBER_MFA_KEY_PATH, randomBytes(32));
  t.after(() => {
    db.close();
    rmSync(dir, { recursive: true, force: true });
    if (old) process.env.MEMBER_MFA_KEY_PATH = old;
    else delete process.env.MEMBER_MFA_KEY_PATH;
  });
  for (const name of ['a', 'b'])
    db.prepare(
      'INSERT INTO members(id,username,password,created_at,recovery_hash) VALUES(?,?,?,0,?)',
    ).run(name, name, 'test', 'test');
  db.prepare(
    "INSERT INTO records(id,kind,status,data,updated_at) VALUES('n','content','published','{}','2026-12-19')",
  ).run();
  const data = { revision: 0, payload: '{"view":"list"}', favorites: ['n', 'n'] };
  assert.equal(writeSpace(db, 'a', data).revision, 1);
  assert.equal(loadSpace(db, 'a').payload, data.payload);
  assert.equal(loadSpace(db, 'b').payload, null);
  assert.throws(() => writeSpace(db, 'a', data), /Outra aba/);
  assert.throws(() => screenComment('vou te matar'));
  assert.throws(() => screenComment('c.a.r.a.l.h.o'));
  assert.throws(() => screenComment('http://portal.exemplo'));
  const app = express();
  app.use(express.json());
  commentPublic(app, db);
  const member = express.Router(),
    admin = express.Router();
  member.use((req, res, next) => {
    req.member = { id: 'a' };
    next();
  });
  participationMember(member, db, () => {});
  participationAdmin(admin, db);
  app.use('/member', member);
  app.use('/owner', admin);
  const server = app.listen(0, '127.0.0.1');
  t.after(() => server.close());
  await once(server, 'listening');
  const call = async (path, method = 'GET', body) => {
    const res = await fetch('http://127.0.0.1:' + server.address().port + path, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    assert.ok(res.ok, String(res.status));
    return res.json();
  };
  const pub = () => call('/api/discussion?id=n&read=1');
  db.prepare("INSERT INTO metadata VALUES('owner-classroom-id','a')").run();
  assert.equal('owner' in (await call('/member/space')), false);
  for (const method of ['GET', 'PUT']) {
    const removed = await fetch('http://127.0.0.1:' + server.address().port + '/owner/classroom-link', { method });
    assert.equal(removed.status, 404);
  }
  await call('/member/comment', 'POST', { record: 'n', body: 'Como faço para participar?' });
  assert.deepEqual((await pub()).rows, [{ id: 'n', comments: 0, saves: 1 }]);
  assert.equal((await pub()).items.length, 0);
  const { items } = await call('/owner/discussion');
  await call('/owner/discussion/' + items[0].id, 'PUT', { status: 'approved' });
  assert.equal((await pub()).rows[0].comments, 1);
  assert.equal((await pub()).items[0].member_id, undefined);
  await call('/owner/discussion/' + items[0].id, 'PUT', { status: 'remove' });
  assert.equal((await pub()).items.length, 0);
  writeSpace(db, 'a', { ...data, revision: 1, favorites: [] });
  assert.equal((await pub()).rows[0].saves, 0);
});
test('sobrecarga da busca de fotos usa espera curta e não inventa fotografia', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'portal6-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  let now = 0,
    calls = 0;
  const source = createFreeImageSource({
    directory: dir,
    clock: () => now,
    fetcher: async () => {
      calls++;
      return Response.json({ error: { code: 'cirrussearch-too-busy-error' } });
    },
  });
  assert.equal(await source({ title: 'Livros' }), null);
  now += 1000;
  await source({ title: 'Livros' });
  assert.equal(calls, 1);
  now += 16 * 60000;
  await source({ title: 'Livros' });
  assert.equal(calls, 2);
});
