import { recordViews } from './views.js';
import { settings } from './settings.js';
import { z } from 'zod';
import { normalize, filterRecords } from '../../shared/filter.js';
import { unpack } from '../db.js';
// A null result excludes a news item. Other content retains its original tags.
// Reuse the expression for the count, tag search and page projection.
const tagsSQL = `CASE WHEN json_extract(data,'$.type')='Notícia'
  THEN visible_news_tags(data) ELSE COALESCE(json_extract(data,'$.tags'),'[]') END`;
const querySchema = z
  .object({
    page: z.coerce.number().int().min(1).max(100000).default(1),
    q: z.string().max(120).default(''),
    country: z.string().max(20).default(''),
    state: z.string().max(20).default(''),
    city: z.string().max(80).default(''),
    type: z.string().max(60).default(''),
    scope: z.string().max(40).default(''),
    level: z.string().max(60).default(''),
  })
  .strict();
export function catalogPage(db, query) {
  const q = querySchema.parse(query),
    conditions = [
      "kind='content'",
      "status='published'",
      "json_extract(data,'$.type')!='Piso salarial'",
    ];
  if (process.env.DEMO_MODE !== 'true') conditions.push('demo=0');
  const args = [];
  for (const key of ['country', 'state', 'city', 'type', 'scope'])
    if (q[key] && q[key] !== 'Todos') {
      conditions.push(
        `search_normalize(COALESCE(json_extract(data,'$.${key}'),${key === 'country' ? "'BR'" : "''"}))=?`,
      );
      args.push(normalize(q[key]));
    }
  if (q.level && q.level !== 'Todos') {
    conditions.push(
      "(json_extract(data,'$.level')='Todos' OR search_normalize(json_extract(data,'$.level'))=?)",
    );
    args.push(normalize(q.level));
  }
  conditions.push(`(${tagsSQL}) IS NOT NULL`);
  for (const term of new Set(normalize(q.q).split(/\s+/).filter(Boolean))) {
    conditions.push(
      `instr(search_normalize(json_extract(data,'$.title')||' '||COALESCE(json_extract(data,'$.summary'),'')||' '||COALESCE(json_extract(data,'$.body'),'')||' '||COALESCE(json_extract(data,'$.sourceName'),'')||' '||(${tagsSQL})),?)>0`,
    );
    args.push(term);
  }
  const where = conditions.join(' AND '),
    size = 24;
  const total = db.prepare(`SELECT COUNT(*) total FROM records WHERE ${where}`).get(...args).total;
  const page = Math.min(q.page, Math.max(1, Math.ceil(total / size)));
  const rows = db
    .prepare(
      `SELECT *, ${tagsSQL} AS public_tags FROM records WHERE ${where} ORDER BY substr(COALESCE(first_published_at,updated_at),1,10) DESC,COALESCE(json_extract(data,'$.editorialPriority'),2),updated_at DESC,id LIMIT ? OFFSET ?`,
    )
    .all(...args, size, (page - 1) * size);
  const showViews = settings(db).features.statistics;
  return {
    items: rows.map((row) => ({
      ...filterRecords([unpack(row)])[0],
      tags: JSON.parse(row.public_tags),
      views: showViews ? recordViews(db, row.id) : null,
    })),
    total,
    page,
    pages: Math.ceil(total / size),
    pageSize: size,
  };
}
