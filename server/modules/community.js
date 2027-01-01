import { Router } from 'express';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { requireStorage } from './member-store.js';
import { settings } from './settings.js';
import { requireAdmin } from '../security.js';
import { envelopeSchema } from './member-contracts.js';
import { saveRecord, publishRecord, recordSchemas, audit } from '../domain.js';

const approvedStory = recordSchemas.story
  .pick({
    title: true,
    body: true,
    author: true,
    anonymous: true,
    categories: true,
    state: true,
    city: true,
    consent: true,
  })
  .extend({
    body: z.string().trim().min(20).max(12000),
    anonymous: z.boolean(),
    author: z.string().trim().max(100),
    city: z.string().trim().max(80),
    state: z.string().regex(/^(?:[A-Z]{2})?$/),
  })
  .strict()
  .refine((s) => s.anonymous || !!s.author, 'Escolha anonimato ou informe o nome de publicação.');
const identifier = z.string().uuid();
import { inbox, openSubmission, auditInbox } from './moderation.js';
export function memberSubmissions(db) {
  const r = Router();
  r.get('/inbox-key', (req, res) => {
    const key = inbox(db);
    res.json(key ? { keyId: key.keyId, publicKey: key.publicKey } : null);
  });
  r.get('/submissions', (req, res) =>
    res.json(
      db
        .prepare(
          `SELECT id,status,created_at,reviewed_at,
          (SELECT r.id FROM records r WHERE r.id=member_submissions.record_id
           AND r.kind='story' AND r.status='published' AND r.demo=0) AS record_id,note FROM member_submissions WHERE member_id=? ORDER BY created_at DESC LIMIT 50`,
        )
        .all(req.member.id),
    ),
  );
  r.post('/submissions/:id', async (req, res) => {
    if (!settings(db).features.voice)
      return res.status(403).json({ error: 'Envio de relatos desativado.' });
    requireStorage(db);
    const id = identifier.parse(req.params.id),
      { keyId, envelope } = z
        .object({ keyId: z.string().regex(/^[a-f0-9]{64}$/), envelope: envelopeSchema })
        .strict()
        .parse(req.body),
      key = inbox(db);
    if (!key || keyId !== key.keyId)
      return res.status(409).json({ error: 'A chave da moderação mudou. Reabra o formulário.' });
    if (envelope.context !== `submission:${req.member.id}:${id}:${keyId}`)
      return res.status(400).json({ error: 'Envelope não pertence a este envio.' });
    await openSubmission(key, req.member.id, id, envelope, approvedStory);
    if (
      db
        .prepare('SELECT COUNT(*) n FROM member_submissions WHERE member_id=? AND created_at>?')
        .get(req.member.id, Date.now() - 86400000).n >= 3
    )
      return res
        .status(429)
        .json({ error: 'Limite de três envios por dia. Acompanhe os anteriores na sua sala.' });
    if (db.prepare('SELECT 1 FROM member_submissions WHERE id=?').get(id))
      return res
        .status(409)
        .json({ error: 'Este envio já foi recebido ou o identificador não está disponível.' });
    db.prepare(
      'INSERT INTO member_submissions(id,member_id,envelope,created_at) VALUES(?,?,?,?)',
    ).run(id, req.member.id, JSON.stringify(envelope), Date.now());
    res.status(201).json({ id, status: 'pending' });
  });
  r.post('/submissions/:id/withdraw', (req, res) => {
    const id = identifier.parse(req.params.id),
      row = db
        .prepare('SELECT * FROM member_submissions WHERE member_id=? AND id=?')
        .get(req.member.id, id);
    if (!row) return res.sendStatus(404);
    if (!['pending', 'approved'].includes(row.status))
      return res.status(409).json({ error: 'Solicitação já encerrada.' });
    db.exec('BEGIN IMMEDIATE');
    try {
      db.prepare(
        "UPDATE member_submissions SET status='withdrawn',envelope='null',reviewed_at=? WHERE member_id=? AND id=?",
      ).run(Date.now(), req.member.id, id);
      if (row.record_id) {
        db.prepare(
          "UPDATE records SET status='draft',updated_at=? WHERE id=? AND kind='story'",
        ).run(new Date().toISOString(), row.record_id);
        audit(db, row.record_id, 'member:' + req.member.id, 'consent-withdrawn', {});
      }
      db.exec('COMMIT');
      res.json({ ok: true });
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }
  });
  return r;
}

export function communityAdmin(db) {
  const r = Router();
  r.use(requireAdmin);
  r.get('/members', (req, res) => {
    const page = z.coerce.number().int().min(1).max(10000).default(1).parse(req.query.page);
    res.json({
      page,
      total: db.prepare('SELECT COUNT(*) n FROM members').get().n,
      blocked: db.prepare("SELECT COUNT(*) n FROM members WHERE status='blocked'").get().n,
      protected: db.prepare('SELECT COUNT(*) n FROM members WHERE mfa_secret IS NOT NULL').get().n,
      pending: db.prepare("SELECT COUNT(*) n FROM member_submissions WHERE status='pending'").get()
        .n,
      active: db
        .prepare(
          'SELECT count(distinct member_id) n FROM member_sessions WHERE expires>? AND last_activity>?',
        )
        .get(Date.now(), Date.now() - 900000).n,
      items: db
        .prepare(
          'SELECT id,username,status,created_at,mfa_secret IS NOT NULL AS mfa FROM members ORDER BY created_at DESC LIMIT 40 OFFSET ?',
        )
        .all((page - 1) * 40),
    });
  });
  r.post('/members/:id/remove', (req, res) => {
    const id = identifier.parse(req.params.id);
    const { username } = z
      .object({ username: z.string().min(1).max(41) })
      .strict()
      .parse(req.body);
    db.exec('BEGIN IMMEDIATE');
    try {
      const row = db.prepare('SELECT username,status FROM members WHERE id=?').get(id);
      if (!row || row.status !== 'blocked' || row.username !== username) {
        db.exec('ROLLBACK');
        return res.sendStatus(row ? 409 : 404);
      }
      db.prepare(
        "DELETE FROM academic_entries WHERE member_id=? AND (status!='approved' OR kind IN ('profile','Perfil acadêmico'))",
      ).run(id);
      db.prepare('UPDATE academic_entries SET member_id=NULL WHERE member_id=?').run(id);
      db.prepare('UPDATE member_security_events SET member_id=NULL WHERE member_id=?').run(id);
      db.prepare("DELETE FROM metadata WHERE key=?").run('registration-city:'+id);
      db.prepare("DELETE FROM members WHERE id=? AND status='blocked'").run(id);
      db.prepare(
        "INSERT INTO member_security_events(member_id,event,created_at) VALUES(NULL,'owner:removed',?)",
      ).run(Date.now());
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
    res.json({ ok: true });
  });
  r.put('/members/:id/status', (req, res) => {
    const id = identifier.parse(req.params.id),
      { status } = z
        .object({ status: z.enum(['active', 'blocked']) })
        .strict()
        .parse(req.body);
    if (!db.prepare('UPDATE members SET status=? WHERE id=?').run(status, id).changes)
      return res.sendStatus(404);
    if (status === 'blocked') db.prepare('DELETE FROM member_sessions WHERE member_id=?').run(id);
    db.prepare('INSERT INTO member_security_events(member_id,event,created_at) VALUES(?,?,?)').run(
      id,
      'owner:' + status,
      Date.now(),
    );
    res.json({ ok: true });
  });
  r.get('/submissions', (req, res) => {
    const status = z
      .enum(['pending', 'approved', 'rejected', 'withdrawn'])
      .default('pending')
      .parse(req.query.status);
    const page = z.coerce.number().int().min(1).max(10000).default(1).parse(req.query.page);
    res.json(
      db
        .prepare(
          `SELECT id,status,created_at,
          (SELECT r.id FROM records r WHERE r.id=member_submissions.record_id
           AND r.kind='story' AND r.status='published' AND r.demo=0) AS record_id,note FROM member_submissions WHERE status=? ORDER BY created_at DESC,id LIMIT 51 OFFSET ?`,
        )
        .all(status, (page - 1) * 50),
    );
  });
  const pending = db.prepare("SELECT * FROM member_submissions WHERE id=? AND status='pending'");
  async function readSubmission(row) {
    return openSubmission(inbox(db), row.member_id, row.id, JSON.parse(row.envelope), approvedStory);
  }
  r.get('/submissions/:id', async (req, res) => {
    const row = pending.get(identifier.parse(req.params.id));
    if (!row) return res.sendStatus(404);
    const story = await readSubmission(row);
    if (pending.get(row.id)?.envelope !== row.envelope) return res.sendStatus(409);
    auditInbox(db, req.user.id, row.id, 'open');
    res.json({ story });
  });
  r.post('/submissions/:id/review', async (req, res) => {
    const id = identifier.parse(req.params.id);
    const row = pending.get(id);
    if (!row) return res.status(409).json({ error: 'Este envio não está mais pendente.' });
    const data = z.discriminatedUnion('action', [
      z.object({ action:z.literal('approve'), privacyChecked:z.literal(true), topicsChecked:z.literal(true) }).strict(),
      z.object({ action:z.literal('reject'), note:z.string().max(500).default('') }).strict(),
    ]).parse(req.body);
    const story = await readSubmission(row);
    db.exec('BEGIN IMMEDIATE');
    try {
      if (pending.get(id)?.envelope !== row.envelope) {
        db.exec('ROLLBACK');
        return res.sendStatus(409);
      }
      let recordId = null;
      if (data.action === 'approve') {
        const record = saveRecord(db, 'story', story, req.user.id, randomUUID());
        recordId = record.id;
        publishRecord(db, recordId, req.user.id);
      }
      db.prepare(
        "UPDATE member_submissions SET status=?,envelope='null',reviewed_at=?,record_id=?,note=? WHERE id=?",
      ).run(
        data.action === 'approve' ? 'approved' : 'rejected',
        Date.now(),
        recordId,
        data.note || '',
        id,
      );
      auditInbox(db, req.user.id, id, data.action);
      db.exec('COMMIT');
      res.json({ ok: true, recordId });
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }
  });
  return r;
}
