import { createHash, randomUUID } from 'node:crypto';
import { portalBase } from '../../shared/portal-url.js';
import { unpack } from '../db.js';

export function migrateInstagram(db) {
  db.exec(`CREATE TABLE IF NOT EXISTS publication_ledger(seq INTEGER PRIMARY KEY AUTOINCREMENT,record_id TEXT NOT NULL UNIQUE,first_at TEXT NOT NULL);
    INSERT OR IGNORE INTO publication_ledger(record_id,first_at) SELECT id,COALESCE(first_published_at,updated_at) FROM records WHERE first_published_at IS NOT NULL OR status='published';
    INSERT OR IGNORE INTO publication_ledger(record_id,first_at) SELECT record_id,MIN(created_at) FROM revisions WHERE action='published' GROUP BY record_id;
    CREATE TRIGGER IF NOT EXISTS publication_ledger_insert AFTER INSERT ON records WHEN NEW.status='published' BEGIN INSERT OR IGNORE INTO publication_ledger(record_id,first_at) VALUES(NEW.id,strftime('%Y-%m-%dT%H:%M:%fZ','now')); END;
    CREATE TRIGGER IF NOT EXISTS publication_ledger_publish AFTER UPDATE OF status ON records WHEN NEW.status='published' BEGIN INSERT OR IGNORE INTO publication_ledger(record_id,first_at) VALUES(NEW.id,strftime('%Y-%m-%dT%H:%M:%fZ','now')); END;
    CREATE TABLE IF NOT EXISTS instagram_history(record_id TEXT PRIMARY KEY,source_key TEXT);
    CREATE TABLE IF NOT EXISTS instagram_queue(id TEXT PRIMARY KEY,record_id TEXT UNIQUE NOT NULL,source_key TEXT NOT NULL UNIQUE,publication_seq INTEGER NOT NULL,payload TEXT NOT NULL,status TEXT NOT NULL,caption TEXT,asset TEXT,container_id TEXT,media_id TEXT,permalink TEXT,attempts INTEGER NOT NULL DEFAULT 0,next_at INTEGER NOT NULL DEFAULT 0,created_at TEXT NOT NULL,updated_at TEXT NOT NULL,error TEXT);
    CREATE INDEX IF NOT EXISTS instagram_due ON instagram_queue(status,next_at);
    CREATE TABLE IF NOT EXISTS instagram_events(id INTEGER PRIMARY KEY,queue_id TEXT,action TEXT NOT NULL,at TEXT NOT NULL,detail TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS instagram_metrics(day TEXT PRIMARY KEY,followers INTEGER,reach INTEGER,views INTEGER,details TEXT NOT NULL);
  `);
  if (
    !db
      .prepare('PRAGMA table_info(instagram_queue)')
      .all()
      .some((c) => c.name === 'planned_at')
  )
    db.exec('ALTER TABLE instagram_queue ADD COLUMN planned_at TEXT');
}
const defaultState = {
  enabled: false,
  mode: 'export',
  activatedAt: null,
  boundary: null,
  intervalMinutes: 30,
  startHour: 10,
  endHour: 20,
  username: 'voz.professor',
};
export function instagramSettings(db) {
  const value = db.prepare("SELECT value FROM metadata WHERE key='instagram-settings'").get();
  return { ...defaultState, ...(value ? JSON.parse(value.value) : {}) };
}
function writeSettings(db, value) {
  db.prepare(
    "INSERT INTO metadata(key,value) VALUES('instagram-settings',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value",
  ).run(JSON.stringify(value));
  return value;
}
export function sourceKey(record) {
  try {
    const url = new URL(record.sourceUrl);
    url.hash = '';
    for (const k of [...url.searchParams.keys()])
      if (/^utm_|^fbclid$/.test(k)) url.searchParams.delete(k);
    return url.href;
  } catch {
    return 'record:' + record.id;
  }
}
export function event(db, id, action, detail = '') {
  db.prepare('INSERT INTO instagram_events(queue_id,action,at,detail) VALUES(?,?,?,?)').run(
    id,
    action,
    new Date().toISOString(),
    String(detail).slice(0, 240),
  );
}
export function activateInstagram(db, { mode = 'export', intervalMinutes = 30 } = {}) {
  if (!['export', 'api'].includes(mode)) throw new Error('Modo inválido.');
  db.exec('BEGIN IMMEDIATE');
  try {
    const current = instagramSettings(db);
    if (!current.activatedAt) {
      // Snapshot and boundary share the publication write lock: no timestamp-only race.
      for (const row of db
        .prepare('SELECT r.* FROM records r JOIN publication_ledger p ON p.record_id=r.id')
        .all()) {
        db.prepare('INSERT OR IGNORE INTO instagram_history(record_id,source_key) VALUES(?,?)').run(
          row.id,
          sourceKey(unpack(row)),
        );
      }
      db.exec(
        'INSERT OR IGNORE INTO instagram_history(record_id) SELECT record_id FROM publication_ledger',
      );
      current.boundary = db
        .prepare('SELECT COALESCE(MAX(seq),0) n FROM publication_ledger')
        .get().n;
      current.activatedAt = new Date().toISOString();
    }
    const next = writeSettings(db, {
      ...current,
      mode,
      enabled: true,
      intervalMinutes: Math.max(15, Math.min(180, Number(intervalMinutes) || 30)),
    });
    event(db, null, 'activated', mode);
    db.exec('COMMIT');
    return next;
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}
export function pauseInstagram(db) {
  event(db, null, 'paused');
  return writeSettings(db, { ...instagramSettings(db), enabled: false });
}
export function configureInstagram(db, config) {
  return writeSettings(db, { ...instagramSettings(db), ...config });
}
export function enqueueNew(db) {
  const config = instagramSettings(db);
  if (!config.enabled || config.boundary === null) return 0;
  const rows = db
    .prepare(
      `SELECT r.*,p.seq FROM records r JOIN publication_ledger p ON p.record_id=r.id WHERE r.kind='content' AND r.status='published' AND r.demo=0 AND json_extract(r.data,'$.type') IN ('Notícia','Legislação') AND p.seq>? AND NOT EXISTS(SELECT 1 FROM instagram_history h WHERE h.record_id=r.id) AND NOT EXISTS(SELECT 1 FROM instagram_queue q WHERE q.record_id=r.id) ORDER BY p.seq LIMIT 1000`,
    )
    .all(config.boundary);
  let count = 0;
  for (const row of rows) {
    const record = unpack(row);
    if (!['Notícia', 'Legislação'].includes(record.type)) continue;
    const key = sourceKey(record);
    if (
      db
        .prepare(
          'SELECT 1 FROM instagram_history WHERE source_key=? UNION ALL SELECT 1 FROM instagram_queue WHERE source_key=? LIMIT 1',
        )
        .get(key, key)
    ) {
      db.prepare('INSERT OR IGNORE INTO instagram_history(record_id,source_key) VALUES(?,?)').run(
        record.id,
        key,
      );
      continue;
    }
    const id = randomUUID(),
      at = new Date().toISOString();
    const inserted = db
      .prepare(
        'INSERT OR IGNORE INTO instagram_queue(id,record_id,source_key,publication_seq,payload,status,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?)',
      )
      .run(id, record.id, key, row.seq, JSON.stringify(record), 'identified', at, at);
    if (inserted.changes) {
      count++;
      event(db, id, 'identified');
    }
  }
  return count;
}
export function validatePost(record) {
  if (record.image && (!/^[a-f0-9]{40}\.jpg$/.test(record.image) || !record.imageCredit))
    return 'A foto precisa estar disponível no acervo autorizado e ter crédito.';
  if (!record.title || record.title.length > 240)
    return 'Manchete ausente ou maior que 240 caracteres: revisão necessária.';
  if (!(record.sourceName || record.source) || !record.sourceUrl)
    return 'Fonte e referência original obrigatórias.';
  try {
    const url = new URL(record.sourceUrl);
    if (
      url.protocol !== 'https:' ||
      url.username ||
      url.password ||
      !url.hostname.includes('.') ||
      /^(localhost|127\.|10\.|192\.168\.)/.test(url.hostname)
    )
      throw 0;
  } catch {
    return 'Referência HTTPS pública inválida.';
  }
  if (!(record.summary || record.body || record.excerpt)) return 'Resumo editorial ausente.';
  const host = new URL(record.sourceUrl).hostname;
  const official =
    host.endsWith('.gov.br') ||
    host.endsWith('.leg.br') ||
    host.endsWith('.jus.br') ||
    host === 'agenciabrasil.ebc.com.br' ||
    host === 'www.gov.uk' ||
    host.endsWith('.unesp.br') ||
    host.endsWith('.usp.br');
  if (!official && !record.reviewedAt)
    return 'Fonte fora do conjunto oficial conhecido: revisão editorial necessária.';
  return null;
}
export function postCaption(record) {
  const photoCredit =
    record.instagramFormat === 'reel'
      ? '\nImagens do vídeo (ilustrativas):\n' +
        record.reelImages
          .map((p) =>
            p.image
              ? `${p.imageCredit}: ${p.sourceUrl}`
              : `${p.author} / Commons · CC0: ${p.sourceUrl}`,
          )
          .join('\n') +
        '\nTrilha: The Measured Truth · fornecida e autorizada pelo responsável.'
      : record.image
        ? `\nFoto: ${record.imageCredit}\nOrigem da foto: ${record.sourceUrl}`
        : record.illustration
          ? `\nImagem ilustrativa: ${record.illustration.author} / Wikimedia Commons\n${record.illustration.sourceUrl}\nLicença CC0: ${record.illustration.licenseUrl}`
          : '';
  const portal = `${portalBase(process.env.PUBLIC_ORIGIN, process.env.BASE_PATH)}?utm_source=instagram&utm_medium=social&utm_campaign=noticias#/detalhe/${encodeURIComponent(record.id || '')}`;
  const tail = `\n\nLeia no portal: ${portal}\n\nFonte: ${record.sourceName || record.source}\n${record.sourceUrl}${photoCredit}\n\nCompartilhe com quem ensina. Acompanhe @voz.professor. Conheça o portal pelo link na bio.\n\n#VozDoProfessor #Educação #Professores ${record.type === 'Legislação' ? '#DireitosDocentes' : '#NotíciasDaEducação'}`;
  const title = `${record.title}\n\n`;
  const room = 2200 - [...(title + tail)].length;
  if (room < 80) throw new Error('Referência muito longa: revise a legenda.');
  const summary = [
    ...String(record.summary || record.excerpt || record.body)
      .replace(/<[^>]*>/g, '')
      .trim(),
  ];
  const text =
    summary.length > room
      ? summary
          .slice(0, room)
          .join('')
          .match(/^.*[.!?](?=\s|$)/s)?.[0] || 'Confira os detalhes na fonte original.'
      : summary.join('');
  return title + text + tail;
}
export const assetName = (item) =>
  createHash('sha256')
    .update(item.id + item.payload)
    .digest('hex') + (JSON.parse(item.payload).instagramFormat === 'reel' ? '.mp4' : '.jpg');
