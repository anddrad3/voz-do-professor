import { randomUUID, randomBytes, createCipheriv, createDecipheriv, createHmac } from 'node:crypto';
import { z } from 'zod';
import { loadMemberMfaKey } from './member-mfa.js';
import { requireStorage } from './member-store.js';
import { settings } from './settings.js';

export function participationTables(db) {
  db.exec(`CREATE TABLE IF NOT EXISTS classroom_space(
 member_id TEXT PRIMARY KEY REFERENCES members(id) ON DELETE CASCADE,
 payload BLOB NOT NULL, revision INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS classroom_saves(
 member_id TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
 record_id TEXT NOT NULL REFERENCES records(id) ON DELETE CASCADE,
 PRIMARY KEY(member_id, record_id));
 CREATE INDEX IF NOT EXISTS saves_by_record ON classroom_saves(record_id);
 CREATE TABLE IF NOT EXISTS article_comments(
 id TEXT PRIMARY KEY, record_id TEXT NOT NULL REFERENCES records(id) ON DELETE CASCADE,
 member_id TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
 body TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'pending', created_at INTEGER NOT NULL);
 CREATE INDEX IF NOT EXISTS comments_by_record ON article_comments(record_id,status,created_at);
 CREATE INDEX IF NOT EXISTS comments_by_member ON article_comments(member_id,created_at);`);
}
const failure = (message, status = 400) => {
  throw Object.assign(new Error(message), { status });
};
const id = z.string().min(1).max(160);
const space = z
  .object({
    revision: z.number().int().nonnegative(),
    favorites: z.array(id).max(100),
    payload: z.string().min(2).max(560000),
  })
  .strict();
const getArticle = (db, k) =>
  settings(db).features.content &&
  db.prepare("SELECT id FROM records WHERE kind='content' AND status='published' AND id=?").get(k);
export function ownerId(db) {
  return db.prepare("SELECT value FROM metadata WHERE key='owner-classroom-id'").get()?.value;
}
function keyFor(user) {
  const secret = loadMemberMfaKey();
  if (!secret) failure('Sincronização temporariamente indisponível.', 503);
  return createHmac('sha256', secret)
    .update('classroom-v1/' + user)
    .digest();
}
export function loadSpace(db, user) {
  const row = db.prepare('SELECT * FROM classroom_space WHERE member_id=?').get(user);
  if (!row) return { revision: 0, payload: null };
  const b = Buffer.from(row.payload),
    dec = createDecipheriv('aes-256-gcm', keyFor(user), b.subarray(0, 12));
  dec.setAuthTag(b.subarray(12, 28));
  return {
    revision: row.revision,
    payload: Buffer.concat([dec.update(b.subarray(28)), dec.final()]).toString(),
  };
}
export function writeSpace(db, user, body) {
  const data = space.parse(body);
  if (Buffer.byteLength(data.payload) > 560000) failure('Limite de armazenamento atingido.');
  requireStorage(db);
  const iv = randomBytes(12),
    enc = createCipheriv('aes-256-gcm', keyFor(user), iv);
  const content = Buffer.concat([enc.update(data.payload), enc.final()]);
  const buf = Buffer.concat([iv, enc.getAuthTag(), content]);
  db.exec('BEGIN IMMEDIATE');
  try {
    const rev =
      db.prepare('SELECT revision FROM classroom_space WHERE member_id=?').get(user)?.revision || 0;
    if (rev !== data.revision)
      failure('Outra aba alterou seus dados. Atualize para sincronizar.', 409);
    db.prepare('INSERT OR REPLACE INTO classroom_space VALUES(?,?,?)').run(user, buf, rev + 1);
    db.prepare('DELETE FROM classroom_saves WHERE member_id=?').run(user);
    const add = db.prepare(
      "INSERT OR IGNORE INTO classroom_saves SELECT ?,id FROM records WHERE id=? AND kind='content' AND status='published'",
    );
    for (const k of new Set(data.favorites)) add.run(user, k);
    db.exec('COMMIT');
    return { revision: rev + 1 };
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
}
export function screenComment(value) {
  const body = z.string().trim().min(4).max(800).parse(value).normalize('NFKC');
  const plain = body
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[0143@$]/g, (c) => ({ 0: 'o', 1: 'i', 4: 'a', 3: 'e', '@': 'a', $: 's' })[c]);
  const compact = plain.replace(/[^a-z]/g, '').replace(/(.)\1+/g, '$1');
  if (
    /[\p{Cf}<>]|https?:|www\.|\S+@\S+|(?:\d[\s.()-]*){8}/iu.test(body) ||
    /(?:porra|caralho|merda|buceta|puta|viado|foder|fodase|filhodaputa|vai se foder|vou te matar|te estupra|matar voce|lixo humano|morra|se mate|macaco|nazista)/i.test(
      plain,
    ) ||
    /(?:caralho|buceta|fodase|filhodaputa|voutematar|teestuprar|vaisefoder|porafoda)/.test(
      compact,
    ) ||
    /(?:^|[^a-z])p\W*o\W*r+\W*a\b/.test(plain)
  )
    failure('Revise seu comentário. Evite ofensas, ameaças, contatos, links e dados pessoais.');
  return body;
}
export function commentPublic(app, db) {
  app.get('/api/discussion', (req, res) => {
    const keys = z.array(id).min(1).max(100).parse([req.query.id].flat());
    if (!settings(db).features.content) return res.sendStatus(404);
    const q = db.prepare(`SELECT r.id,
 (SELECT count(*) FROM article_comments WHERE record_id=r.id AND status='approved') comments,
 (SELECT count(*) FROM classroom_saves WHERE record_id=r.id) saves
 FROM records r WHERE r.id=? AND r.kind='content' AND r.status='published'`);
    const rows = keys.map((k) => q.get(k)).filter(Boolean);
    const items =
      rows.length === 1 && req.query.read === '1'
        ? db
            .prepare(
              "SELECT id,body,created_at FROM article_comments WHERE record_id=? AND status='approved' ORDER BY created_at DESC LIMIT 50",
            )
            .all(rows[0].id)
        : [];
    res.json({ rows, items });
  });
}
export function participationMember(r, db, budget) {
  r.get('/space', (req, res) =>
    res.json({
      ...loadSpace(db, req.member.id),
      owner: ownerId(db) === req.member.id,
      legacy: !!req.member.public_key,
    }),
  );
  r.put('/space', (req, res) => {
    budget(db, 'space:' + req.member.id, 80, 60000);
    res.json(writeSpace(db, req.member.id, req.body));
  });
  r.post('/comment', (req, res) => {
    const user = req.member.id;
    budget(db, 'comments:' + user, 8, 3600000);
    const input = z.object({ record: id, body: z.string() }).strict().parse(req.body);
    if (!getArticle(db, input.record)) return res.sendStatus(404);
    const body = screenComment(input.body);
    requireStorage(db);
    if (
      db
        .prepare('SELECT 1 FROM article_comments WHERE member_id=? AND record_id=? AND body=?')
        .get(user, input.record, body)
    )
      failure('Comentário já recebido.', 409);
    db.prepare('INSERT INTO article_comments VALUES(?,?,?,?,?,?)').run(
      randomUUID(),
      input.record,
      user,
      body,
      'pending',
      Date.now(),
    );
    res.status(201).json({ status: 'pending' });
  });
}
export function participationAdmin(r, db) {
  r.get('/discussion', (_, res) =>
    res.json({
      items: db
        .prepare(
          `SELECT c.id,c.body,c.created_at,c.status,json_extract(r.data,'$.title') title FROM article_comments c JOIN records r ON r.id=c.record_id ORDER BY (c.status='pending') DESC, c.created_at DESC LIMIT 100`,
        )
        .all(),
    }),
  );
  r.put('/discussion/:id', (req, res) => {
    const status = z.enum(['approved', 'remove']).parse(req.body.status);
    const key = z.string().uuid().parse(req.params.id);
    const result =
      status === 'remove'
        ? db.prepare('DELETE FROM article_comments WHERE id=?').run(key)
        : db
            .prepare(
              "UPDATE article_comments SET status='approved' WHERE id=? AND status='pending'",
            )
            .run(key);
    if (!result.changes) return res.sendStatus(404);
    res.json({ ok: true });
  });
  r.get('/classroom-link', (req, res) =>
    res.json({
      username:
        db.prepare('SELECT username FROM members WHERE id=?').get(ownerId(db) || '')?.username ||
        '',
    }),
  );
  r.put('/classroom-link', (req, res) => {
    const name = z.string().trim().max(40).parse(req.body.username).toLowerCase();
    const member = db
      .prepare("SELECT id FROM members WHERE username=? AND status='active'")
      .get(name);
    if (name && !member) failure('Conta não encontrada.');
    if (member)
      db.prepare("INSERT OR REPLACE INTO metadata(key,value) VALUES('owner-classroom-id',?)").run(
        member.id,
      );
    else db.prepare("DELETE FROM metadata WHERE key='owner-classroom-id'").run();
    res.json({ ok: true });
  });
}
