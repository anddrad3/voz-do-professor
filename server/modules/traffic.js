import { Router, json } from 'express';
import { z } from 'zod';
import { limiter } from '../security.js';
import { settings } from './settings.js';
import { currentMonth } from './statistics.js';
import { TRAFFIC_SOURCES } from '../../shared/traffic.js';
import { TERMS_VERSION } from '../../shared/terms.js';
export function trafficRouter(db) {
  const r = Router();
  r.post(
    '/',
    limiter(5),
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
        .object({ source: z.enum(TRAFFIC_SOURCES), consentVersion: z.literal(TERMS_VERSION) })
        .strict()
        .parse(req.body);
      if (!req.member || !db.prepare('SELECT 1 FROM member_terms WHERE member_id=? AND version=?').get(req.member.id, TERMS_VERSION))
        return res.sendStatus(403);
      if (!settings(db).features.statistics) return res.sendStatus(204);
      const month = currentMonth();
      db.prepare(
        'INSERT INTO traffic_monthly(month,source,total) VALUES(?,?,1) ON CONFLICT(month,source) DO UPDATE SET total=total+1',
      ).run(month, data.source);
      const year = Number(month.slice(0, 4)) - 2;
      db.prepare('DELETE FROM traffic_monthly WHERE month<=?').run(year + month.slice(4));
      res.sendStatus(204);
    },
  );
  return r;
}
