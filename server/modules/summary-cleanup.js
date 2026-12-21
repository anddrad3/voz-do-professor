import { createHash, randomUUID } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { LEGAL_BASES } from './legislation.js';
import { commentsOnInput, sourceBody, usableSummary, withoutSummary } from './summary-quality.js';

const digest = (value) => createHash('sha256').update(value).digest('hex');
const scope = "kind='content' AND status='published' AND demo=0";
const legacy = 'Resumo por IA limitado ao título, ementa ou trecho disponibilizado pela fonte.';

function reason(data) {
  if (!data.automatic || !data.aiGenerated || !data.sourceUrl || data.sourceOnly) return;
  const text = data.summary || data.body || '';
  if (commentsOnInput(text) || commentsOnInput(data.body)) return 'commentary';
  if (data.summaryBasis !== legacy) return;
  const reference = LEGAL_BASES.find((base) => base.url === data.sourceUrl);
  // The historical daily importer only had a title for regional and UK
  // feeds, an approved excerpt for EBC and a static note for references.
  // ALEAC ementas were overwritten. Do not infer their length from the summary.
  const known =
    data.excerpt ||
    reference ||
    data.sourceName === 'Agência Brasil / EBC' ||
    data.sourceName === 'Department for Education / GOV.UK' ||
    data.attribution?.startsWith('Resumo original limitado ao título');
  if (
    known &&
    !sourceBody({ data: { title: data.title, excerpt: data.excerpt }, basis: reference?.body })
  )
    return 'short';
  if (!usableSummary(text)) return 'format';
  if (!known) return 'unknown';
}

function readBackup(path) {
  const { version, rows, checksum } = JSON.parse(readFileSync(path, 'utf8'));
  if (version !== 1 || !Array.isArray(rows) || digest(JSON.stringify(rows)) !== checksum)
    throw new Error('Cópia dos resumos inválida.');
  return rows;
}

function apply(db, rows, restore) {
  const update = db.prepare(
    `UPDATE records SET data=? WHERE ${scope} AND id=? AND data=? AND revision=?`,
  );
  db.exec('BEGIN IMMEDIATE');
  try {
    for (const { id, revision, before, after } of rows) {
      const args = restore ? [before, id, after, revision] : [after, id, before, revision];
      if (update.run(...args).changes !== 1)
        throw new Error('Catálogo alterado. Operação cancelada sem sobrescrever edições.');
    }
    db.exec('COMMIT');
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
  return rows.length;
}

// Call only in the process owning the database, before accepting requests.
// This backup contains just the affected public records, never other tables.
export function cleanSummaries(db, directory) {
  const records = db.prepare(`SELECT id,revision,data FROM records WHERE ${scope}`).all();
  const report = {
    inspected: records.length,
    commentary: 0,
    short: 0,
    format: 0,
    unknown: 0,
    removed: 0,
  };
  const rows = [];
  for (const { id, revision, data: before } of records) {
    const data = JSON.parse(before),
      why = reason(data);
    if (!why) continue;
    report[why]++;
    if (why === 'unknown') continue;
    rows.push({ id, revision, before, after: JSON.stringify(withoutSummary(data)) });
  }
  if (!rows.length) return report;
  mkdirSync(directory, { recursive: true, mode: 0o700 });
  const name = 'resumos-rc5-' + randomUUID() + '.json';
  const file = join(directory, name);
  const checksum = digest(JSON.stringify(rows));
  writeFileSync(file, JSON.stringify({ version: 1, checksum, rows }), {
    mode: 0o600,
    flag: 'wx',
    flush: true,
  });
  const verified = readBackup(file);
  if (digest(JSON.stringify(verified)) !== checksum) throw new Error('Cópia não confirmada.');
  return { ...report, backup: name, removed: apply(db, verified, false) };
}

export function restoreSummaries(db, file) {
  return apply(db, readBackup(file), true);
}
