import { Router } from 'express';
import { z } from 'zod';
import { token, hash, passwordMatches, requireAdmin } from '../security.js';
import { sessionTiming } from './admin-session.js';
import { consumeSecondFactor, loginBudget } from './totp.js';
export function adminAuth(db) {
  const r = Router();
  const cookiePath = `${(process.env.BASE_PATH || '').replace(/\/$/, '')}/api/admin`;
  r.get('/session', (req, res) =>
    res.json({
      user: req.user ? { id: req.user.id, name: req.user.name, role: 'admin' } : null,
      csrf: req.session?.csrf || null,
      ...sessionTiming(db, req.session),
      secondFactorRequired:
        process.env.ADMIN_WEB_ENABLED === 'true' ||
        !!db.prepare('SELECT 1 FROM admin_factors LIMIT 1').get(),
    }),
  );
  r.post('/login', async (req, res) => {
    const budget = loginBudget(db);
    if (!budget.allowed)
      return res
        .set('Retry-After', String(budget.retryAfter))
        .status(429)
        .json({ error: 'Muitas tentativas. Aguarde 15 minutos antes de tentar novamente.' });
    const { password, code } = z
      .object({ password: z.string().min(1).max(256), code: z.string().max(64).optional() })
      .strict()
      .parse(req.body);
    const user = db.prepare('SELECT * FROM admin_users LIMIT 1').get();
    if (!user || !(await passwordMatches(password, user.password)))
      return res.status(401).json({ error: 'Credencial inválida.' });
    const needsFactor =
      process.env.ADMIN_WEB_ENABLED === 'true' ||
      !!db.prepare('SELECT 1 FROM admin_factors WHERE user_id=?').get(user.id);
    if (needsFactor && !consumeSecondFactor(db, user.id, code))
      return res.status(401).json({
        error:
          'Senha ou código inválido. Use um código novo do autenticador ou um código de recuperação.',
      });
    db.prepare('DELETE FROM admin_login_budget').run();
    if (req.session) db.prepare('DELETE FROM admin_sessions WHERE token=?').run(req.session.token);
    const raw = token(),
      csrf = token();
    db.prepare('DELETE FROM admin_sessions WHERE expires<?').run(Date.now());
    db.prepare('INSERT INTO admin_sessions VALUES(?,?,?,?)').run(
      hash(raw),
      user.id,
      Date.now() + 8 * 3600000,
      csrf,
    );
    res.cookie('voz_session', raw, {
      httpOnly: true,
      sameSite: 'strict',
      secure: process.env.ADMIN_HTTPS === 'true',
      path: cookiePath,
      maxAge: 8 * 3600000,
    });
    db.prepare('INSERT INTO admin_session_activity(token,last_activity) VALUES(?,?)').run(
      hash(raw),
      Date.now(),
    );
    const active = db.prepare('SELECT * FROM admin_sessions WHERE token=?').get(hash(raw));
    res.json({
      user: { id: user.id, name: user.name, role: 'admin' },
      csrf,
      ...sessionTiming(db, active),
    });
  });
  r.post('/activity', requireAdmin, (req, res) => {
    // Only explicit user activity renews idle time. Background reads never keep a session alive.
    db.prepare('UPDATE admin_session_activity SET last_activity=? WHERE token=?').run(
      Date.now(),
      req.session.token,
    );
    res.json(sessionTiming(db, req.session));
  });
  r.post('/logout', (req, res) => {
    if (req.session) db.prepare('DELETE FROM admin_sessions WHERE token=?').run(req.session.token);
    res.clearCookie('voz_session', { path: cookiePath });
    res.json({ ok: true });
  });
  return r;
}
