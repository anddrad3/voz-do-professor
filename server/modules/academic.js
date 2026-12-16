import { prepareMedia, sendMedia, photo, scans } from './academic-media.js';
import { connectionPath } from './research-path.js';
import { openWorks } from './research-discovery.js';
import { knowledge, concepts, reasonLabels } from './knowledge.js';
import { primarySources } from '../../shared/acervos.js';
import { Router } from 'express';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { requireAdmin, limiter } from '../security.js';
import { normalize } from '../../shared/filter.js';
import { kinds, origins, categories } from '../../shared/academic.js';
import { settings } from './settings.js';
import { requireStorage } from './member-store.js';

export function migrateAcademic(db) {
  db.exec(`CREATE TABLE IF NOT EXISTS academic_entries(
 id TEXT PRIMARY KEY,member_id TEXT REFERENCES members(id),kind TEXT NOT NULL,
 status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('approved','pending','rejected','withdrawn')),
 data TEXT NOT NULL, searchable TEXT NOT NULL, created INTEGER NOT NULL, reviewed INTEGER, note TEXT NOT NULL DEFAULT '',reviewer TEXT);
 CREATE TABLE IF NOT EXISTS academic_migrations(name TEXT PRIMARY KEY);
 CREATE TABLE IF NOT EXISTS academic_media(entry_id TEXT PRIMARY KEY REFERENCES academic_entries(id) ON DELETE CASCADE, type TEXT NOT NULL, body BLOB NOT NULL);
 CREATE TRIGGER IF NOT EXISTS academic_purge AFTER UPDATE OF status ON academic_entries WHEN new.status IN ('withdrawn','rejected') BEGIN DELETE FROM academic_media WHERE entry_id=new.id; END;
 CREATE INDEX IF NOT EXISTS acad_status ON academic_entries(status,created DESC);
 CREATE INDEX IF NOT EXISTS acad_owner ON academic_entries(member_id,created DESC);
 CREATE TABLE IF NOT EXISTS academic_terms(entry_id TEXT NOT NULL REFERENCES academic_entries(id) ON DELETE CASCADE,
 kind TEXT NOT NULL, term TEXT NOT NULL,PRIMARY KEY(entry_id,kind,term));
 CREATE INDEX IF NOT EXISTS acad_lookup ON academic_terms(term,kind);
 CREATE TABLE IF NOT EXISTS academic_reviews(entry_id TEXT NOT NULL, decision TEXT NOT NULL,actor TEXT NOT NULL, at INTEGER NOT NULL);`);
  for (const [key, title, date, institution, summary, keywords, url] of primarySources) {
    if (db.prepare('SELECT 1 FROM academic_entries WHERE id=?').get(key)) continue;
    const d = {
      kind: 'Fonte histórica',
      title,
      date,
      institution,
      summary,
      keywords,
      url,
      area: 'História',
      authors: [date < '1889' ? 'Império do Brasil' : 'Brasil'],
      period: date < '1889' ? 'Brasil Império' : 'Brasil República',
      place: 'Brasil',
      license: 'Índice de metadados. Consulte o acervo para condições de reprodução.',
      origin: 'Documento de acervo',
    };
    transaction(db, () => {
      db.prepare(
        "INSERT INTO academic_entries(id,kind,status,data,searchable,created,reviewed) VALUES(?,?,'approved',?,?,?,?)",
      ).run(
        key,
        d.kind,
        JSON.stringify(d),
        normalize([title, summary, ...keywords, d.area, d.period, d.institution].join(' ')),
        Date.now(),
        Date.now(),
      );
      indexEntry(db, key, d);
    });
  }
  if (!db.prepare("SELECT 1 FROM academic_migrations WHERE name='concepts-v2'").get()) {
    transaction(db, () => {
      for (const r of db.prepare('SELECT id,data FROM academic_entries').all())
        indexEntry(db, r.id, JSON.parse(r.data));
      db.prepare("INSERT INTO academic_migrations(name) VALUES('concepts-v2')").run();
    });
  }
}
const short = z.string().trim().max(240);
const link = z
  .string()
  .trim()
  .url()
  .max(1600)
  .refine((v) => {
    if (!URL.canParse(v)) return false;
    const u = new URL(v);
    return (
      u.protocol === 'https:' &&
      !u.username &&
      !u.password &&
      u.hostname.includes('.') &&
      !u.hostname.endsWith('.local')
    );
  });
const orcid = z
  .string()
  .regex(/^\d{4}-\d{4}-\d{4}-\d{3}[\dX]$/)
  .refine((v) => {
    const raw = v.replaceAll('-', '');
    let sum = 0;
    for (const n of raw.slice(0, -1)) sum = (sum + Number(n)) * 2;
    const c = (12 - (sum % 11)) % 11;
    return raw.at(-1) === (c === 10 ? 'X' : String(c));
  });
const date = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((v) => !isNaN(Date.parse(v)) && new Date(v).toISOString().startsWith(v));
const base = {
  title: short.min(2),
  summary: z.string().trim().min(20).max(3500),
  area: z.enum(categories),
  keywords: z.array(short.min(2).max(70)).min(1).max(12),
  institution: short.default(''),
  consent: z.literal(true),
};
export const academicSchema = z.union([
  z
    .object({
      ...base,
      kind: z.literal(kinds[0]),
      education: short.default(''),
      portrait: photo.optional(),
      keepPhoto: z.boolean().default(false),
      orcid: orcid.or(z.literal('')).default(''),
      url: link.or(z.literal('')).default(''),
    })
    .strict(),
  z
    .object({
      ...base,
      kind: z.enum(kinds.slice(1)),
      authors: z.array(short.min(2)).min(1).max(12),
      url: link.or(z.literal('')).default(''),
      pages: scans.optional(),
      license: short.min(3),
      origin: z.enum(origins),
      date: date.or(z.literal('')).default(''),
      period: short.default(''),
      place: short.default(''),
      doi: z
        .string()
        .trim()
        .max(200)
        .regex(/^(?:10\.\d{4,9}\/\S+)?$/i)
        .default(''),
      references: z.string().trim().max(4500).default(''),
      cites: z.array(z.string().uuid()).max(20).default([]),
      showProfile: z.boolean().default(false),
    })
    .strict()
    .refine((d) => d.url || d.pages?.length, 'Anexe um trabalho ou informe um link autorizado.')
    .refine(
      (d) => !d.cites.length || d.references.length > 0,
      'Inclua as referências que sustentam a relação.',
    )
    .refine(
      (d) => d.kind !== 'Fonte histórica' || (d.institution && d.origin === 'Documento de acervo'),
      'Informe o acervo e marque documento de acervo.',
    ),
]);
const id = z.string().uuid(),
  page = z.coerce.number().int().min(1).max(10000).default(1);
const allowed = (db, kind) => {
  const flags = settings(db).features;
  return flags.academic && (kind !== 'Fonte histórica' || flags.archive);
};
const blocked = (res) => res.status(403).json({ error: 'Esta área está desativada.' });
const missing = (res) => res.status(404).json({ error: 'Item indisponível.' });
const visible = (db) => (settings(db).features.archive ? '1' : "kind<>'Fonte histórica'");
const terms = (s) => [...new Set(s.map((x) => normalize(x).trim()).filter(Boolean))];
function indexEntry(db, item, d) {
  const put = db.prepare('INSERT OR IGNORE INTO academic_terms VALUES(?,?,?)');
  for (const term of concepts(normalize([d.title, d.summary, ...d.keywords].join(' '))))
    put.run(item, 'concept', term);
  for (const word of terms(d.keywords)) put.run(item, 'topic', word);
  for (const author of terms(d.authors || [d.title])) put.run(item, 'author', author);
  for (const target of d.cites || []) put.run(item, 'citation', target);
  if (d.period) put.run(item, 'period', normalize(d.period));
  put.run(item, 'area', d.area);
}
function transaction(db, fn) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const v = fn();
    db.exec('COMMIT');
    return v;
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}
const compact = (row) => {
  const d = JSON.parse(row.data);
  return {
    id: row.id,
    title: d.title,
    kind: d.kind,
    area: d.area,
    authors: d.authors || [],
    keywords: d.keywords,
    summary: d.summary.slice(0, 280),
    url: d.url,
    updatedAt: new Date(row.reviewed).toISOString(),
  };
};
export function getAcademic(db, key) {
  if (!allowed(db)) return null;
  const row = db
    .prepare("SELECT * FROM academic_entries WHERE id=? AND status='approved'")
    .get(key);
  if (!row || !allowed(db, row.kind)) return null;
  const { consent, cites, showProfile, ...data } = JSON.parse(row.data);
  const profile = data.kind === kinds[0];
  const links = db.prepare(
    `SELECT id,data,reviewed FROM academic_entries WHERE member_id=? AND status='approved' AND ${visible(db)} AND id<>? AND ${profile ? "json_extract(data,'$.showProfile')=1" : "kind='Perfil acadêmico'"} ORDER BY created DESC LIMIT 12`,
  );
  return {
    id: key,
    ...data,
    updatedAt: new Date(row.reviewed).toISOString(),
    linked: profile || showProfile ? links.all(row.member_id, key).map(compact) : [],
  };
}
export function searchAcademic(db, { q = '', kind = '', offset = 0, limit = 24 } = {}) {
  if (!allowed(db)) return [];
  const words = terms(q.split(/\s+/)).slice(0, 6);
  return db
    .prepare(
      `SELECT id,data,reviewed FROM academic_entries WHERE status='approved' AND ${visible(db)} AND (?='' OR kind=?) ${words.map(() => 'AND instr(searchable,?)>0').join(' ')} ORDER BY created DESC,id LIMIT ? OFFSET ?`,
    )
    .all(kind, kind, ...words, limit, offset)
    .map(compact);
}
export function academicPublic(db) {
  const r = Router();
  r.use(limiter(80));
  r.get('/', (req, res) => {
    if (!allowed(db)) return blocked(res);
    const input = z
      .object({ page, q: short.default(''), kind: z.enum(['', ...kinds]).default('') })
      .strict()
      .parse(req.query);
    const result = searchAcademic(db, { ...input, offset: (input.page - 1) * 24, limit: 25 });
    res.json({ items: result.slice(0, 24), more: result.length > 24 });
  });
  r.get('/:id/media', (req, res) => {
    const key = id.parse(req.params.id);
    if (!getAcademic(db, key)) return missing(res);
    return sendMedia(db, key, res);
  });
  r.get('/discovery', limiter(6), async (req, res) => {
    if (!allowed(db)) return blocked(res);
    try {
      res.json(await openWorks(req.query.q));
    } catch (e) {
      if (e instanceof z.ZodError) throw e;
      res
        .status(503)
        .json({ error: 'OpenAlex indisponível. A pesquisa interna continua disponível.' });
    }
  });
  r.get('/:id/path/:target', limiter(10), (req, res) => {
    const type = z
      .enum(['all', ...Object.keys(reasonLabels)])
      .default('all')
      .parse(req.query.type);
    const route = connectionPath(db, id.parse(req.params.id), id.parse(req.params.target), type);
    if (!route) return missing(res);
    res.json(route);
  });
  r.get('/:id/graph', (req, res) => {
    const opts = z
      .object({ type: z.enum(['all', ...Object.keys(reasonLabels)]).default('all'), page })
      .strict()
      .parse(req.query);
    const result = knowledge(db, id.parse(req.params.id), opts);
    if (!result) return missing(res);
    res.json(result);
  });
  r.get('/:id', (req, res) => {
    const d = getAcademic(db, id.parse(req.params.id));
    if (!d) return missing(res);
    res.json(d);
  });
  return r;
}
export function academicMember(db) {
  const r = Router();
  r.get('/', (req, res) =>
    res.json(
      db
        .prepare(
          "SELECT id,json_extract(data,'$.title') title,kind,status,note,created FROM academic_entries WHERE member_id=? ORDER BY created DESC LIMIT 100",
        )
        .all(req.member.id),
    ),
  );
  r.post('/references', limiter(10), (req, res) => {
    if (!allowed(db) || !settings(db).features.knowledge) return blocked(res);
    const { text } = z
      .object({ text: z.string().max(15000) })
      .strict()
      .parse(req.body);
    const refs = normalize(text);
    const hits = db
      .prepare(
        `SELECT id,data,reviewed FROM academic_entries WHERE status='approved' AND ${visible(db)} AND kind<>? AND
    (length(json_extract(data,'$.title'))>=16 OR length(json_extract(data,'$.doi'))>0) ORDER BY reviewed DESC LIMIT 3000`,
      )
      .iterate(kinds[0]);
    const out = [];
    for (const row of hits) {
      const work = JSON.parse(row.data);
      if (
        (work.doi && refs.includes(normalize(work.doi))) ||
        (work.title.length >= 16 && refs.includes(normalize(work.title)))
      ) {
        out.push({ id: row.id, title: work.title });
        if (out.length >= 20) break;
      }
    }
    res.json(out);
  });
  r.post('/', limiter(5), async (req, res) => {
    const parsed = academicSchema.parse(req.body);
    if (!allowed(db, parsed.kind)) return blocked(res);
    requireStorage(db);
    const media = await prepareMedia(parsed);
    if (
      !db
        .prepare(
          "SELECT 1 FROM member_sessions s JOIN members m ON s.member_id=m.id WHERE s.token=? AND m.id=? AND m.status='active' AND s.expires>? AND s.last_activity>?",
        )
        .get(req.memberSession.token, req.member.id, Date.now(), Date.now() - 900000) ||
      !settings(db).features.members
    )
      return blocked(res);
    const { portrait, pages, keepPhoto, ...d } = parsed;
    if (media) d.media = media.type;
    if (!media && keepPhoto) {
      const last = db
        .prepare(
          "SELECT a.id FROM academic_entries a JOIN academic_media b ON a.id=b.entry_id WHERE a.member_id=? AND a.status='approved' AND b.type='jpeg'",
        )
        .get(req.member.id);
      if (last) d.media = 'jpeg';
    }
    const used = db
      .prepare(
        'SELECT (page_count-freelist_count)*page_size bytes FROM pragma_page_count(),pragma_freelist_count(),pragma_page_size()',
      )
      .get().bytes;
    if (used + (media?.body.length || 0) > 23 * 1024 * 1024)
      return res.status(413).json({ error: 'Espaço insuficiente. Envie um link autorizado.' });
    if (!allowed(db, d.kind)) return blocked(res);
    requireStorage(db);
    const member = req.member.id,
      at = Date.now(),
      key = randomUUID();
    if (
      db
        .prepare('SELECT count(*) n FROM academic_entries WHERE member_id=? AND created>?')
        .get(member, at - 86400000).n >= 5
    )
      return res.status(429).json({ error: 'Limite de cinco envios acadêmicos em 24 horas.' });
    if (
      d.kind === kinds[0] &&
      db
        .prepare("SELECT 1 FROM academic_entries WHERE member_id=? AND kind=? AND status='pending'")
        .get(member, d.kind)
    )
      return res.status(409).json({ error: 'Já existe uma revisão de perfil pendente.' });
    for (const target of d.cites || []) if (!getAcademic(db, target)) return missing(res);
    const searchable = normalize(
      [
        d.title,
        d.summary,
        d.area,
        ...d.keywords,
        ...(d.authors || []),
        d.institution,
        d.orcid,
        d.doi,
        d.period,
        d.place,
      ].join(' '),
    );
    transaction(db, () => {
      db.prepare(
        'INSERT INTO academic_entries(id,member_id,kind,data,searchable,created) VALUES(?,?,?,?,?,?)',
      ).run(key, member, d.kind, JSON.stringify(d), searchable, at);
      if (media)
        db.prepare('INSERT INTO academic_media VALUES(?,?,?)').run(key, media.type, media.body);
      else if (d.media === 'jpeg')
        db.prepare(
          "INSERT INTO academic_media SELECT ?,b.type,b.body FROM academic_media b JOIN academic_entries a ON a.id=b.entry_id WHERE a.member_id=? AND a.status='approved' AND b.type='jpeg' LIMIT 1",
        ).run(key, member);
      indexEntry(db, key, d);
    });
    res.status(201).json({ id: key, status: 'pending' });
  });
  r.post('/:id/withdraw', (req, res) => {
    const key = id.parse(req.params.id);
    const n = transaction(db, () => {
      const changed = db
        .prepare(
          "UPDATE academic_entries SET status='withdrawn',reviewed=? WHERE id=? AND member_id=? AND status IN ('pending','approved')",
        )
        .run(Date.now(), key, req.member.id).changes;
      if (changed)
        db.prepare("INSERT INTO academic_reviews VALUES(?,'withdrawn',?,?)").run(
          key,
          req.member.id,
          Date.now(),
        );
      return changed;
    });
    if (!n) return missing(res);
    res.json({ ok: true });
  });
  return r;
}
export function academicAdmin(db) {
  const r = Router();
  r.use(requireAdmin);
  r.get('/:id/media', (req, res) => sendMedia(db, id.parse(req.params.id), res, true));
  r.get('/', (req, res) => {
    const status = z
      .enum(['pending', 'approved', 'withdrawn', 'rejected'])
      .default('pending')
      .parse(req.query.status);
    const rows = db
      .prepare(
        'SELECT id,data,created,note FROM academic_entries WHERE status=? ORDER BY created,id LIMIT 11 OFFSET ?',
      )
      .all(status, (page.parse(req.query.page) - 1) * 10);
    res.json(rows.map((row) => ({ ...row, data: JSON.parse(row.data) })));
  });
  r.post('/:id/review', (req, res) => {
    const key = id.parse(req.params.id),
      input = z
        .object({
          decision: z.enum(['approved', 'rejected', 'withdrawn']),
          note: z.string().trim().max(500).default(''),
          verified: z.boolean().default(false),
        })
        .strict()
        .parse(req.body);
    const row = db.prepare('SELECT * FROM academic_entries WHERE id=?').get(key);
    if (!row) return missing(res);
    if (input.decision === 'approved') {
      if (!input.verified || !allowed(db, row.kind)) return blocked(res);
      for (const target of JSON.parse(row.data).cites || [])
        if (!getAcademic(db, target)) return missing(res);
    }
    const expected = input.decision === 'withdrawn' ? 'approved' : 'pending';
    const n = transaction(db, () => {
      const updated = db
        .prepare(
          'UPDATE academic_entries SET status=?,reviewer=?,reviewed=?,note=? WHERE id=? AND status=?',
        )
        .run(input.decision, req.user.id, Date.now(), input.note, key, expected);
      if (updated.changes && input.decision === 'approved' && row.kind === kinds[0]) {
        const prior = db
          .prepare(
            "UPDATE academic_entries SET status='withdrawn',reviewed=?,reviewer=? WHERE member_id=? AND kind=? AND id<>? AND status='approved' RETURNING id",
          )
          .all(Date.now(), req.user.id, row.member_id, row.kind, key);
        for (const item of prior)
          db.prepare("INSERT INTO academic_reviews VALUES(?,'withdrawn',?,?)").run(
            item.id,
            req.user.id,
            Date.now(),
          );
      }
      if (updated.changes)
        db.prepare('INSERT INTO academic_reviews VALUES(?,?,?,?)').run(
          key,
          input.decision,
          req.user.id,
          Date.now(),
        );
      return updated.changes;
    });
    if (!n) return res.status(409).json({ error: 'A situação deste item mudou.' });
    res.json({ ok: true });
  });
  return r;
}
