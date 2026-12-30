import { registration, savePlace, placeKey } from './registration.js';
import { Router, json } from 'express';
import { randomUUID, createPublicKey } from 'node:crypto';
import { z } from 'zod';
import { token, hash, passwordHash, passwordMatches, clientAddress, limiter } from '../security.js';
import { settings } from './settings.js';
import { TERMS_VERSION } from '../../shared/terms.js';
import { memberVault, requireStorage } from './member-store.js';
import { memberMfa, loadMemberMfaKey } from './member-mfa.js';
import { participationMember } from './participation.js';
import { academicMember } from './academic.js';
import { memberSubmissions } from './community.js';
import { b64, keyBackupSchema, envelopeSchema } from './member-contracts.js';
export { keyBackupSchema, envelopeSchema } from './member-contracts.js';

const username = z
  .string()
  .trim()
  .toLowerCase()
  .min(3)
  .max(40)
  .regex(/^[a-z0-9][a-z0-9_.-]+$/);
import { memberMail, smtpSettings, mailFields } from './member-mail.js';
import { assessPassword } from '../../shared/password.js';
const password = z
  .string()
  .max(128)
  .refine((v) => assessPassword(v).valid);
const path = () => `${(process.env.BASE_PATH || '').replace(/\/$/, '')}/api`;
const safeMember = (db,m) => ({
  registration: db.prepare('SELECT value FROM metadata WHERE key=?').get(placeKey(m.id))?.value || '',
  termsVersion: db.prepare('SELECT version FROM member_terms WHERE member_id=? AND version=?').get(m.id, TERMS_VERSION)?.version || null,
  id: m.id, username: m.username, mfaEnabled: !!m.mfa_secret });
const idSchema = z.string().uuid();
function event(db, id, type) {
  db.prepare('INSERT INTO member_security_events(member_id,event,created_at) VALUES(?,?,?)').run(
    id,
    type,
    Date.now(),
  );
  db.prepare('DELETE FROM member_security_events WHERE created_at<?').run(
    Date.now() - 90 * 86400000,
  );
}
export function budget(db, key, limit, windowMs) {
  const at = Date.now();
  db.prepare('DELETE FROM member_limits WHERE until<=?').run(at);
  let salt = db.prepare("SELECT value FROM metadata WHERE key='member-limit-salt'").get()?.value;
  if (!salt) {
    salt = token();
    db.prepare("INSERT INTO metadata VALUES('member-limit-salt',?)").run(salt);
  }
  const id = hash(salt + '|' + key);
  if (db.prepare('SELECT COUNT(*) n FROM member_limits').get().n > 10000)
    throw Object.assign(Error('Serviço ocupado.'), { status: 429 });
  db.prepare(
    'INSERT INTO member_limits VALUES(?,1,?) ON CONFLICT(id) DO UPDATE SET attempts=attempts+1',
  ).run(id, at + windowMs);
  if (db.prepare('SELECT attempts FROM member_limits WHERE id=?').get(id).attempts > limit)
    throw Object.assign(Error('Muitas tentativas. Aguarde antes de tentar novamente.'), {
      status: 429,
    });
}
export function memberSession(db) {
  return (req, res, next) => {
    const raw = (req.headers.cookie || '')
      .split(';')
      .map((x) => x.trim())
      .find((x) => x.startsWith('voz_member='))
      ?.slice(11);
    if (raw && /^[a-f0-9]{64}$/.test(raw)) {
      const s = db.prepare('SELECT * FROM member_sessions WHERE token=?').get(hash(raw));
      if (s && s.expires > Date.now() && s.last_activity > Date.now() - 15 * 60000) {
        const member = db
          .prepare("SELECT * FROM members WHERE id=? AND status='active'")
          .get(s.member_id);
        if (member) {
          req.member = member;
          req.memberSession = s;
        }
      } else if (s) db.prepare('DELETE FROM member_sessions WHERE token=?').run(s.token);
    }
    next();
  };
}
export function requireMember(req, res, next) {
  if (!req.member)
    return res.status(401).json({
      error: 'Entre na Minha Sala de Aula para continuar.',
      code: 'MEMBER_LOGIN_REQUIRED',
    });
  next();
}
export function memberCsrf(req, res, next) {
  if (
    req.memberSession &&
    !['GET', 'HEAD', 'OPTIONS'].includes(req.method) &&
    req.headers['x-csrf-token'] !== req.memberSession.csrf
  )
    return res.status(403).json({ error: 'Sessão desatualizada. Entre novamente.' });
  next();
}
function signIn(db, res, m) {
  const raw = token(),
    csrf = token(),
    at = Date.now();
  db.prepare('DELETE FROM member_sessions WHERE expires<=? OR last_activity<?').run(
    at,
    at - 15 * 60000,
  );
  const sessions = db
    .prepare('SELECT token FROM member_sessions WHERE member_id=? ORDER BY created_at DESC')
    .all(m.id);
  for (const s of sessions.slice(4))
    db.prepare('DELETE FROM member_sessions WHERE token=?').run(s.token);
  db.prepare('INSERT INTO member_sessions VALUES(?,?,?,?,?,?)').run(
    hash(raw),
    m.id,
    csrf,
    at,
    at + 8 * 3600000,
    at,
  );
  res.cookie('voz_member', raw, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict',
    path: path(),
    maxAge: 8 * 3600000,
  });
  return { user: safeMember(db,m), csrf, expiresAt: at + 8 * 3600000, idleMinutes: 15 };
}
export function membersRouter(db, mailConfig = smtpSettings()) {
  const mail = memberMail(db, mailConfig);
  const r = Router(),
    mfa = memberMfa(db, loadMemberMfaKey());
  // Rebuilding the classroom reads several resources. Keep writes, OTP and
  // unauthenticated requests on their original per-network limits.
  const networkLimit = limiter(90),
    memberReads = limiter(90, 60000, (req) => req.member.id);
  let hashing = 0;
  r.use(
    (req, res, next) => {
      res.set('Cache-Control', 'no-store');
      if (!settings(db).features.members)
        return res.status(403).json({ error: 'Contas ainda não habilitadas.' });
      if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
        if (
          req.headers.origin !== (process.env.PUBLIC_ORIGIN || 'http://127.0.0.1:3001') ||
          req.headers['sec-fetch-site'] === 'cross-site'
        )
          return res.status(403).json({ error: 'Origem não autorizada.' });
        if (!req.is('application/json')) return res.sendStatus(415);
      }
      next();
    },
    (req, res, next) =>
      req.member && req.method === 'GET'
        ? memberReads(req, res, next)
        : networkLimit(req, res, next),
    memberCsrf,
    (req, res, next) =>
      req.member && req.path === '/space' && req.method === 'PUT' ? json({limit:'610kb',inflate:false})(req,res,next) : req.member && req.path === '/academic' && req.method === 'POST'
        ? json({ limit: '3500kb', inflate: false })(req, res, next)
        : json({ limit: '130kb' })(req, res, next),
  );
  r.post('/registration', requireMember, memberCsrf, (req,res)=>{
    const {place}=z.object({place:registration}).strict().parse(req.body);
    savePlace(db,req.member.id,place);
    res.json({ok:true});
  });
  r.post('/accept-terms', requireMember, memberCsrf, (req,res)=>{
    z.object({termsVersion:z.literal(TERMS_VERSION)}).strict().parse(req.body);
    db.prepare('INSERT OR IGNORE INTO member_terms VALUES(?,?,?)').run(req.member.id, TERMS_VERSION, Date.now());
    res.json({ok:true});
  });
  r.get('/session', (req, res) =>
    res.json({
      user: req.member ? safeMember(db,req.member) : null,
      csrf: req.memberSession?.csrf || null,
      idleMinutes: 15,
      expiresAt: req.memberSession?.expires,
      idleDeadline: req.memberSession ? req.memberSession.last_activity + 900000 : null,
      mfaAvailable: mfa.available,
    }),
  );
  mail.install(r, username, budget);
  const auth = z
    .object({ username, password, ...mailFields, registration, termsAccepted:z.literal(true), termsVersion: z.literal(TERMS_VERSION) })
    .strict();
  r.post('/register', async (req, res) => {
    const input = auth.parse(req.body);
    requireStorage(db);
    budget(db, 'registration:' + clientAddress(req), 5, 86400000);
    budget(db, 'registration:global', 100, 86400000);
    const fingerprint = mail.verify('register', input);
    if (hashing >= 2) return res.status(429).json({ error: 'Aguarde antes de tentar novamente.' });
    if (db.prepare('SELECT 1 FROM members WHERE username=?').get(input.username))
      return res
        .status(409)
        .json({ error: 'Não foi possível cadastrar este identificador. Escolha outro.' });
    hashing++;
    try {
      const id = randomUUID(),
        recovery = token(),
        digest = await passwordHash(input.password);
      // Recheck uniqueness after asynchronous password derivation.
      if (db.prepare('SELECT 1 FROM members WHERE username=?').get(input.username))
        return res.status(409).json({ error: 'Identificador indisponível.' });
      db.prepare(
        'INSERT INTO members(id,username,password,created_at,recovery_hash) VALUES(?,?,?,?,?)',
      ).run(id, input.username, digest, Date.now(), hash(recovery));
      savePlace(db,id,input.registration);
      const m = db.prepare('SELECT * FROM members WHERE id=?').get(id);
      db.prepare('INSERT INTO member_terms(member_id,version,accepted_at) VALUES(?,?,?)').run(
        id,
        TERMS_VERSION,
        Date.now(),
      );
      db.prepare('INSERT INTO member_addresses VALUES(?,?)').run(id, fingerprint);
      event(db, id, 'registered');
      res.status(201).json(signIn(db, res, m));
    } finally {
      hashing--;
    }
  });
  r.post('/login', async (req, res) => {
    const input = z
      .object({
        username,
        password: z.string().min(1).max(128),
        code: z
          .string()
          .regex(/^\d{6}$/)
          .optional(),
      })
      .strict()
      .parse(req.body);
    budget(db, 'login-ip:' + clientAddress(req), 15, 15 * 60000);
    budget(db, 'login-user:' + input.username, 10, 15 * 60000);
    if (hashing >= 2) return res.status(429).json({ error: 'Aguarde antes de tentar novamente.' });
    hashing++;
    try {
      const m = db.prepare('SELECT * FROM members WHERE username=?').get(input.username);
      const valid = await passwordMatches(
        input.password,
        m?.password || '0'.repeat(64) + ':' + '0'.repeat(128),
      );
      const current = m && db.prepare('SELECT * FROM members WHERE id=?').get(m.id);
      if (
        !valid ||
        !current ||
        current.password !== m.password ||
        current.status !== 'active' ||
        (current.mfa_secret && !mfa.consume(current, input.code))
      )
        return res.status(401).json({
          error: 'Não foi possível autenticar. Confira senha e código do autenticador, se ativado.',
        });
      if (req.memberSession)
        db.prepare('DELETE FROM member_sessions WHERE token=?').run(req.memberSession.token);
      event(db, m.id, 'login');
      res.json(signIn(db, res, current));
    } finally {
      hashing--;
    }
  });
  r.post('/recover', async (req, res) => {
    const input = z
      .object({ username, password, ...mailFields })
      .strict()
      .parse(req.body);
    budget(db, 'reset-ip:' + clientAddress(req), 12, 900000);
    budget(db, 'reset-user:' + input.username, 8, 900000);
    if (hashing >= 2) return res.status(429).json({ error: 'Aguarde um instante.' });
    const fingerprint = mail.verify('reset', input);
    const m = db
      .prepare(
        "SELECT m.id,m.password FROM members m JOIN member_addresses a ON m.id=a.member_id WHERE a.fingerprint=? AND m.username=? AND m.status='active'",
      )
      .get(fingerprint, input.username);
    if (!m) return res.status(400).json({ error: 'Pedido inválido ou expirado.' });
    hashing++;
    try {
      const digest = await passwordHash(input.password);
      db.exec('BEGIN IMMEDIATE');
      try {
        const changed = db
          .prepare(
            "UPDATE members SET password=?, recovery_hash=? WHERE id=? AND password=? AND status='active'",
          )
          .run(digest, hash(token()), m.id, m.password);
        if (!changed.changes)
          throw Object.assign(Error('Solicite um novo código.'), { status: 409 });
        db.prepare('DELETE FROM member_sessions WHERE member_id=?').run(m.id);
        db.prepare('DELETE FROM member_mfa_pending WHERE member_id=?').run(m.id);
        event(db, m.id, 'password-reset');
        db.exec('COMMIT');
      } catch (e) {
        db.exec('ROLLBACK');
        throw e;
      }
      res.json({ ok: true });
    } finally {
      hashing--;
    }
  });
  r.post('/recover-legacy', async (req, res) => {
    const input = z
      .object({ username, password, recoveryCode: z.string().regex(/^[a-f0-9]{64}$/) })
      .strict()
      .parse(req.body);
    budget(db, 'recover:' + clientAddress(req), 5, 15 * 60000);
    budget(db, 'recover-user:' + input.username, 5, 15 * 60000);
    const member = db
      .prepare(
        "SELECT * FROM members WHERE username=? AND status='active' AND recovery_hash=? AND NOT EXISTS (SELECT 1 FROM member_addresses WHERE member_id=members.id)",
      )
      .get(input.username, hash(input.recoveryCode));
    if (!member) return res.status(401).json({ error: 'Não foi possível recuperar esta conta.' });
    if (hashing >= 2) return res.status(429).json({ error: 'Aguarde antes de tentar novamente.' });
    hashing++;
    try {
      const digest = await passwordHash(input.password),
        recovery = token();
      const changed = db
        .prepare(
          "UPDATE members SET password=?,recovery_hash=?,mfa_secret=NULL,mfa_last_step=-1 WHERE id=? AND recovery_hash=? AND status='active'",
        )
        .run(digest, hash(recovery), member.id, hash(input.recoveryCode));
      if (!changed.changes) return res.status(401).json({ error: 'Código já utilizado.' });
      db.prepare('DELETE FROM member_sessions WHERE member_id=?').run(member.id);
      db.prepare('DELETE FROM member_mfa_pending WHERE member_id=?').run(member.id);
      event(db, member.id, 'recovered');
      res.json({
        ...signIn(db, res, db.prepare('SELECT * FROM members WHERE id=?').get(member.id)),
        recoveryCode: recovery,
      });
    } finally {
      hashing--;
    }
  });
  r.use(requireMember);
  r.use((req, res, next) => {
    if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method))
      db.prepare('UPDATE member_sessions SET last_activity=? WHERE token=?').run(
        Date.now(),
        req.memberSession.token,
      );
    next();
  });
  participationMember(r,db,budget);
  r.post('/activity', (req, res) => res.json({ ok: true }));
  r.post('/logout', (req, res) => {
    db.prepare('DELETE FROM member_sessions WHERE token=?').run(req.memberSession.token);
    res.clearCookie('voz_member', { path: path() });
    res.json({ ok: true });
  });
  r.post('/mfa/start', async (req, res) => {
    const input = z
      .object({ password: z.string().min(1).max(128) })
      .strict()
      .parse(req.body);
    budget(db, 'mfa:' + req.member.id, 5, 15 * 60000);
    if (
      !(await passwordMatches(input.password, req.member.password)) ||
      !db.prepare('SELECT 1 FROM member_sessions WHERE token=?').get(req.memberSession.token)
    )
      return res.status(401).json({ error: 'Senha inválida.' });
    res.json(mfa.start(req.member));
  });
  r.post('/mfa/confirm', (req, res) => {
    const { code } = z
      .object({ code: z.string().regex(/^\d{6}$/) })
      .strict()
      .parse(req.body);
    budget(db, 'mfa-confirm:' + req.member.id, 6, 5 * 60000);
    if (!mfa.confirm(req.member, code))
      return res.status(400).json({ error: 'Código inválido ou expirado.' });
    db.prepare('DELETE FROM member_sessions WHERE member_id=?').run(req.member.id);
    event(db, req.member.id, 'mfa-enabled');
    res.json(signIn(db, res, db.prepare('SELECT * FROM members WHERE id=?').get(req.member.id)));
  });
  r.get('/keys', (req, res) =>
    res.json({
      publicKey: req.member.public_key,
      backup: req.member.key_backup ? JSON.parse(req.member.key_backup) : null,
    }),
  );
  r.post('/keys', (req, res) => {
    const input = z
      .object({ publicKey: b64(120, 124), backup: keyBackupSchema })
      .strict()
      .parse(req.body);
    let key;
    try {
      key = createPublicKey({
        key: Buffer.from(input.publicKey, 'base64url'),
        type: 'spki',
        format: 'der',
      });
    } catch {
      return res.status(400).json({ error: 'Chave pública inválida.' });
    }
    if (key.asymmetricKeyType !== 'ec' || key.asymmetricKeyDetails?.namedCurve !== 'prime256v1')
      return res.status(400).json({ error: 'Curva não permitida.' });
    if (req.member.public_key)
      return res.status(409).json({
        error: 'Este cofre já tem uma chave. Ela não pode ser substituída silenciosamente.',
      });
    db.prepare(
      'UPDATE members SET public_key=?,key_backup=? WHERE id=? AND public_key IS NULL',
    ).run(input.publicKey, JSON.stringify(input.backup), req.member.id);
    event(db, req.member.id, 'vault-created');
    res.json({ ok: true });
  });
  r.get('/vault', (req, res) => res.json(memberVault(db, req.member.id).list()));
  r.get('/vault/:id', (req, res) => {
    const id = idSchema.parse(req.params.id),
      item = memberVault(db, req.member.id).get(id);
    if (!item) return res.sendStatus(404);
    res.json({ ...item, envelope: JSON.parse(item.envelope) });
  });
  r.put('/vault/:id', (req, res) => {
    const id = idSchema.parse(req.params.id),
      input = z
        .object({ envelope: envelopeSchema, revision: z.number().int().min(0) })
        .strict()
        .parse(req.body);
    if (!req.member.public_key || input.envelope.context !== `member:${req.member.id}:item:${id}`)
      return res.status(400).json({ error: 'Envelope não pertence a esta conta e item.' });
    const item = memberVault(db, req.member.id).put(id, input.envelope, input.revision);
    res.json({ id, revision: item.revision });
  });
  r.delete('/vault/:id', (req, res) => {
    const id = idSchema.parse(req.params.id);
    if (!memberVault(db, req.member.id).remove(id)) return res.sendStatus(404);
    res.json({ ok: true });
  });
  r.use('/academic', academicMember(db));
  r.use(memberSubmissions(db));
  return r;
}
