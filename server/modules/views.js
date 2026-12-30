import { Router, json } from 'express';
import { z } from 'zod';
import { limiter } from '../security.js';
import { settings } from './settings.js';
import { unpack } from '../db.js';
import { featureForKind } from '../../shared/features.js';
import { TERMS_VERSION } from '../../shared/terms.js';
import { VIEW_PAGES } from '../../shared/views.js';

export function publicRecord(db, id) {
  const r = unpack(
    db.prepare("SELECT * FROM records WHERE id=? AND status='published' AND demo=0").get(id),
  );
  const feature =
    r?.kind === 'opportunity' && ['Concurso público', 'Processo simplificado'].includes(r.type)
      ? 'contests'
      : featureForKind(r?.kind);
  return r &&
    settings(db).features[feature] &&
    !(r.kind === 'content' && r.type === 'Piso salarial')
    ? r
    : null;
}
export function recordViews(db, id) {
  return db.prepare('SELECT COALESCE(SUM(total),0) n FROM page_views WHERE record_id=?').get(id).n;
}
export function viewReport(db, { from = '2000-01', to = '2099-12' } = {}) {
  const rows = db
    .prepare(
      'SELECT substr(day,1,7) label,SUM(total) value FROM page_views WHERE substr(day,1,7)>=? AND substr(day,1,7)<=? GROUP BY label ORDER BY label',
    )
    .all(from, to);
  return {
    total: rows.reduce((n, r) => n + r.value, 0),
    timeline: rows,
    since: db.prepare('SELECT MIN(day) day FROM page_views').get().day,
    updatedAt: new Date().toISOString(),
  };
}
export function viewsRouter(db) {
  const r = Router();
  r.get('/:id', limiter(120), (req, res) => {
    if (!settings(db).features.statistics || !publicRecord(db, req.params.id))
      return res.sendStatus(404);
    res.json({ views: recordViews(db, req.params.id) });
  });
  r.post(
    '/',
    limiter(40),
    (req, res, next) => {
      if (
        req.headers.origin !== (process.env.PUBLIC_ORIGIN || 'http://127.0.0.1:3000') ||
        req.headers['sec-fetch-site'] === 'cross-site'
      )
        return res.sendStatus(403);
      if (!req.is('application/json')) return res.sendStatus(415);
      next();
    },
    json({ limit: '1kb' }),
    (req, res) => {
      const data = z
        .object({
          page: z.enum(VIEW_PAGES),
          recordId: z.string().min(1).max(100).optional(),
          consentVersion: z.literal(TERMS_VERSION),
        })
        .strict()
        .parse(req.body);
      if (!req.member || !db.prepare('SELECT 1 FROM member_terms WHERE member_id=? AND version=?').get(req.member.id, TERMS_VERSION))
        return res.sendStatus(403);
      if (!settings(db).features.statistics) return res.sendStatus(204);
      if (
        (data.page === 'detalhe') !== !!data.recordId ||
        (data.recordId && !publicRecord(db, data.recordId))
      )
        return res.sendStatus(404);
      const day = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'America/Sao_Paulo',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      }).format(new Date());
      db.prepare(
        'INSERT INTO page_views(day,page,record_id,total) VALUES(?,?,?,1) ON CONFLICT(day,page,record_id) DO UPDATE SET total=total+1',
      ).run(day, data.page, data.recordId || '');
      res.json({ views: data.recordId ? recordViews(db, data.recordId) : null });
    },
  );
  return r;
}
