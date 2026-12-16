import { settings } from './settings.js';
// Breadth-first traversal. A term is expanded at its first (shortest) encounter.
export function connectionPath(db, from, to, type = 'all') {
  const f = settings(db).features;
  if (!f.academic || !f.knowledge) return null;
  const visible =
    "a.status='approved' AND (" + (f.archive ? '1' : '0') + " OR a.kind<>'Fonte histórica')";
  const item = db.prepare(
    "SELECT a.id,json_extract(a.data,'$.title') title FROM academic_entries a WHERE a.id=? AND " +
      visible,
  );
  if (!item.get(from) || !item.get(to)) return null;
  const entries = db.prepare(
    "SELECT kind,term FROM academic_terms WHERE entry_id=? ORDER BY CASE kind WHEN 'citation' THEN 1 WHEN 'topic' THEN 2 WHEN 'area' THEN 9 ELSE 5 END",
  );
  const same = db.prepare(
    'SELECT a.id FROM academic_terms t JOIN academic_entries a ON t.entry_id=a.id WHERE t.kind=? AND t.term=? AND ' +
      visible +
      ' ORDER BY a.id LIMIT 501',
  );
  const allowed = (k) => type === 'all' || type === k;
  const seen = new Map([[from, null]]),
    queue = [from],
    terms = new Set();
  let capped = false;
  function add(id, via, reason) {
    if (seen.has(id)) return;
    if (seen.size >= 500) {
      capped = true;
      return;
    }
    seen.set(id, { via, reason });
    queue.push(id);
  }
  for (let i = 0; i < queue.length && !seen.has(to); i++) {
    const id = queue[i];
    if (allowed('citation')) for (const r of same.all('citation', id)) add(r.id, id, 'Citado por');
    for (const { kind, term } of entries.all(id)) {
      if (kind === 'citation') {
        if (!item.get(term)) continue;
        if (allowed('citation')) add(term, id, 'Citação conferida');
        if (!allowed('source')) continue;
      } else if (!allowed(kind)) continue;
      const token = kind + ':' + term;
      if (terms.has(token)) continue;
      terms.add(token);
      const reason =
        kind === 'citation'
          ? 'Fonte em comum'
          : ({
              author: 'Autoria coincidente',
              area: 'Área',
              period: 'Período',
              concept: 'Afinidade sugerida',
              topic: 'Tema',
            }[kind] || 'Tema') +
            ' · ' +
            term;
      for (const r of same.all(kind, term)) add(r.id, id, reason);
    }
  }
  const steps = [];
  if (seen.has(to))
    for (let id = to; id; id = seen.get(id)?.via)
      steps.unshift({ ...item.get(id), reason: seen.get(id)?.reason || '' });
  return { steps, capped };
}
