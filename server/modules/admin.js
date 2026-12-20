import {participationAdmin} from './participation.js';
import { recordViews, viewReport } from './views.js';
import { Router } from 'express';
import { z } from 'zod';
import { requireAdmin } from '../security.js';
import { records, unpack, now } from '../db.js';
import { saveRecord, publishRecord, audit, qualityReport } from '../domain.js';
import { settings, setFeatures } from './settings.js';
import { FEATURES } from '../../shared/features.js';
import { ownerProfile, saveOwnerProfile, sanitizeOwnerProfile } from './owner-profile.js';
import { adminReleaseInfo } from './releases.js';
import {
  activateInstagram,
  pauseInstagram,
  instagramSettings,
  configureInstagram,
} from './instagram-store.js';
import { instagramDirectory } from './instagram.js';
import { resolve } from 'node:path';
import { profileImage } from './instagram-profile.js';
import { mediaDirectory } from './news-media.js';
export function admin(db, { automation, instagram } = {}) {
  const r = Router();
  r.use(requireAdmin);
  participationAdmin(r,db);
  r.get('/media/:file', (req, res) => {
    if (
      !/^[a-f0-9]{40}\.jpg$/.test(req.params.file) ||
      !db
        .prepare("SELECT 1 FROM records WHERE kind='content' AND json_extract(data,'$.image')=?")
        .get(req.params.file)
    )
      return res.sendStatus(404);
    res.set('Cache-Control', 'no-store').sendFile(resolve(mediaDirectory(), req.params.file));
  });
  r.get('/profile', (req, res) => res.json(ownerProfile(db, req.user)));
  r.put('/profile', async (req, res) =>
    res.json(saveOwnerProfile(db, req.user, await sanitizeOwnerProfile(req.body))),
  );
  r.get('/changelog', (req, res) => res.json(adminReleaseInfo()));
  r.get('/views', (req, res) => res.json(viewReport(db)));
  r.get('/dashboard', (req, res) =>
    res.json({
      release: adminReleaseInfo(),
      views: viewReport(db),
      records: db
        .prepare('SELECT kind,status,COUNT(*) total FROM records WHERE demo=0 GROUP BY kind,status')
        .all(),
      ai: automation?.gemini?.status() || null,
      instagram: instagram?.status() || null,
      encryptedBackup: JSON.parse(
        db.prepare("SELECT value FROM metadata WHERE key='encrypted-backup-status'").get()?.value ||
          'null',
      ),
      latest:
        db
          .prepare(
            'SELECT day,status,finished_at FROM ai_daily_runs ORDER BY started_at DESC LIMIT 1',
          )
          .get() || null,
    }),
  );
  r.get('/instagram', (req, res) => {
    const page = Math.max(1, Math.min(10000, Number(req.query.page) || 1));
    const status =
      typeof req.query.status === 'string' && /^[a-z-]{1,30}$/.test(req.query.status)
        ? req.query.status
        : '';
    const where = status ? 'WHERE status=?' : '';
    const args = status ? [status] : [];
    res.json({
      state: instagram?.status() || { ...instagramSettings(db), configured: false },
      page,
      total: db.prepare(`SELECT COUNT(*) total FROM instagram_queue ${where}`).get(...args).total,
      queue: db
        .prepare(
          `SELECT * FROM instagram_queue ${where} ORDER BY publication_seq DESC LIMIT 24 OFFSET ?`,
        )
        .all(...args, (page - 1) * 24)
        .map((row) => ({ ...row, payload: JSON.parse(row.payload) })),
      events: db
        .prepare('SELECT action,at,detail FROM instagram_events ORDER BY id DESC LIMIT 20')
        .all(),
    });
  });
  r.get('/instagram/profile', (req, res) =>
    res.json(instagram?.profile() || { profile: null, posts: [] }),
  );
  r.post('/instagram/profile/refresh', async (req, res) => {
    if (!instagram) return res.sendStatus(503);
    res.json(await instagram.refreshProfile());
  });
  r.get('/instagram/media/:id/image', async (req, res) => {
    if (!/^(avatar|\d{1,30})$/.test(req.params.id)) return res.sendStatus(404);
    const bytes = await profileImage(db, req.params.id, instagramDirectory());
    if (req.query.download === '1') res.attachment(`instagram-${req.params.id}.jpg`);
    res.type('jpeg').send(bytes);
  });
  r.post('/instagram/activate', async (req, res) => {
    const data = z
      .object({
        confirmation: z.literal('SOMENTE NOVAS PUBLICACOES'),
        mode: z.enum(['export', 'api']),
        intervalMinutes: z.number().int().min(15).max(180).default(30),
      })
      .strict()
      .parse(req.body);
    if (data.mode === 'api') {
      if (!instagram) return res.status(503).json({ error: 'Integração não configurada.' });
      await instagram.verifyAccount();
    }
    res.json(activateInstagram(db, data));
  });
  r.post('/instagram/pause', (req, res) => res.json(pauseInstagram(db)));
  r.put('/instagram/settings', (req, res) => {
    const config = z
      .object({
        startHour: z.number().int().min(10).max(22),
        endHour: z.number().int().min(11).max(23),
        intervalMinutes: z.number().int().min(15).max(180),
      })
      .strict()
      .refine((v) => v.endHour > v.startHour)
      .parse(req.body);
    res.json(configureInstagram(db, config));
  });
  r.get('/costs', (req, res) => {
    const rows = db
      .prepare(
        "SELECT strftime('%Y-%m-%d',at/1000,'unixepoch','-3 hours') day,purpose,model,COUNT(*) calls,SUM(input_tokens) input,SUM(output_tokens) output,SUM(cost_microusd)/1000000.0 usd,SUM(CASE WHEN measured=0 THEN cost_microusd ELSE 0 END)/1000000.0 uncertainUsd FROM ai_usage WHERE billing_mode='paid' AND at>? GROUP BY day,purpose,model ORDER BY day DESC LIMIT 180",
      )
      .all(Date.now() - 90 * 86400000);
    res.json({
      rows,
      instagramAiUsd: 0,
      scope: 'Somente este portal. Não inclui outros projetos nem desenvolvimento com Codex.',
    });
  });
  r.post('/instagram/check', async (req, res) => {
    if (!instagram) return res.sendStatus(503);
    void instagram.tick();
    res.status(202).json({ ok: true });
  });
  r.post('/instagram/:id/reel-test', async (req, res) => {
    z.object({ confirmation: z.literal('PUBLICAR UM REEL DE TESTE') })
      .strict()
      .parse(req.body);
    if (!instagram) return res.sendStatus(503);
    res.status(202).json(await instagram.testReel(req.params.id));
  });
  r.post('/instagram/:id/retry', (req, res) => {
    z.object({ confirmation: z.literal('REVISADO') })
      .strict()
      .parse(req.body);
    // Ambiguous publish/container operations are never manually blindly retried.
    const changed = db
      .prepare(
        "UPDATE instagram_queue SET status='identified',attempts=0,next_at=0,error=NULL WHERE id=? AND status IN ('review','failed') AND container_id IS NULL AND asset IS NULL",
      )
      .run(req.params.id).changes;
    if (!changed)
      return res.status(409).json({
        error:
          'Este item exige conciliação ou já foi preparado. Reenvio bloqueado para evitar duplicata.',
      });
    res.json({ ok: true });
  });
  r.get('/instagram/:id/image', (req, res) => {
    const row = db.prepare('SELECT asset FROM instagram_queue WHERE id=?').get(req.params.id);
    if (!row?.asset || !/^[a-f0-9]{64}\.(jpg|mp4)$/.test(row.asset)) return res.sendStatus(404);
    res.download(
      resolve(instagramDirectory(), row.asset.replace(/\.mp4$/, '.jpg')),
      'voz-do-professor-' + req.params.id + '.jpg',
    );
  });
  r.get('/instagram/:id/video', (req, res) => {
    const row = db.prepare('SELECT asset FROM instagram_queue WHERE id=?').get(req.params.id);
    if (!row?.asset || !/^[a-f0-9]{64}\.mp4$/.test(row.asset)) return res.sendStatus(404);
    if (req.query.download === '1') res.attachment('voz-do-professor-' + req.params.id + '.mp4');
    res.sendFile(resolve(instagramDirectory(), row.asset));
  });
  r.delete('/stories/:id', (req, res) => {
    z.object({ confirmation: z.literal('EXCLUIR') })
      .strict()
      .parse(req.body);
    const row = db.prepare("SELECT id FROM records WHERE id=? AND kind='story'").get(req.params.id);
    if (!row) return res.status(404).json({ error: 'Relato não encontrado.' });
    db.exec('BEGIN IMMEDIATE');
    try {
      db.prepare('DELETE FROM revisions WHERE record_id=?').run(row.id);
      db.prepare("DELETE FROM records WHERE id=? AND kind='story'").run(row.id);
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
    res.json({ ok: true });
  });
  r.get('/settings', (req, res) => res.json(settings(db)));
  r.put('/settings', (req, res) => {
    const schema = z
      .object(Object.fromEntries(Object.keys(FEATURES).map((k) => [k, z.boolean()])))
      .strict();
    res.json(setFeatures(db, schema.parse(req.body.features)));
  });
  r.get('/automation', (req, res) =>
    res.json({
      jobs: db.prepare('SELECT * FROM imports ORDER BY started_at DESC LIMIT 30').all(),
      sources: automation?.sources || [],
      ai: automation?.gemini?.status() || null,
      daily: db.prepare('SELECT * FROM ai_daily_runs ORDER BY day DESC LIMIT 30').all(),
    }),
  );
  r.post('/automation/run', (req, res) => {
    if (!automation) return res.status(503).json({ error: 'Sincronização indisponível.' });
    void automation.run();
    res.status(202).json({ ok: true });
  });
  r.post('/automation/rebuild', (req, res) => {
    z.object({ confirmation: z.literal('RECRIAR NOTICIAS E LEGISLACAO') })
      .strict()
      .parse(req.body);
    if (!automation) return res.status(503).json({ error: 'Sincronização indisponível.' });
    void automation.run({ rebuild: true });
    res.status(202).json({ ok: true });
  });
  r.post('/automation/pause', (req, res) => {
    const { paused } = z.object({ paused: z.boolean() }).strict().parse(req.body);
    db.prepare(
      "INSERT INTO metadata VALUES('ai-owner-paused',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value",
    ).run(String(paused));
    res.json({ paused });
  });
  r.get('/records/:kind', (req, res) =>
    res.json(
      records(db, req.params.kind, false).map((r) => ({ ...r, views: recordViews(db, r.id) })),
    ),
  );
  r.post('/records/:kind', (req, res) =>
    res.status(201).json(saveRecord(db, req.params.kind, req.body, req.user.name)),
  );
  r.put('/records/:kind/:id', (req, res) => {
    if (!db.prepare('SELECT 1 FROM records WHERE id=?').get(req.params.id))
      return res.status(404).json({ error: 'Registro não encontrado.' });
    res.json(saveRecord(db, req.params.kind, req.body, req.user.name, req.params.id));
  });
  r.post('/records/:id/publish', (req, res) => {
    z.object({ attestation: z.literal(true) }).parse(req.body);
    res.json(publishRecord(db, req.params.id, req.user.name));
  });
  r.post('/records/:id/archive', (req, res) => {
    const record = unpack(db.prepare('SELECT * FROM records WHERE id=?').get(req.params.id));
    if (!record) return res.status(404).json({ error: 'Registro não encontrado.' });
    db.prepare("UPDATE records SET status='archived',updated_at=? WHERE id=?").run(
      now(),
      record.id,
    );
    audit(db, record.id, req.user.name, 'archived', record);
    res.json({ ok: true });
  });
  r.get('/quality', (req, res) => res.json(qualityReport(db)));
  return r;
}
