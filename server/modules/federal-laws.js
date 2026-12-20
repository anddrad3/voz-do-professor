import { normalize } from '../../shared/filter.js';
import { recordSchemas } from '../domain.js';
import { boundedFetch, saveAutomatic } from './automation.js';
import { settings } from './settings.js';

export const senateUrl = (year) =>
  'https://legis.senado.leg.br/dadosabertos/legislacao/lista?tipo=LEI&ano=' + year;
export function federalLaws(raw, year, day) {
  const list = JSON.parse(raw)?.ListaDocumento?.documentos?.documento;
  if (!Array.isArray(list)) throw Error('Catálogo do Senado indisponível');
  return list
    .flatMap((row) => {
      if (
        !row ||
        row.tipo !== 'LEI-n' ||
        !/^\d{1,12}$/.test(row.id) ||
        String(row.anoassinatura) !== String(year) ||
        !row.ementa ||
        !row.normaNome
      )
        return [];
      const body = String(row.ementa).replace(/\s+/g, ' ').trim();
      const date = String(row.dataassinatura).split('/').reverse().join('-');
      if (
        !date ||
        date > day ||
        !/\b(educacao|educaciona\w*|escolar\w*|escolas?|ensino|professor\w*|docente\w*|magisterio|universitari\w*|universidades?|alfabetiza\w*|fundeb|curricular\w*|pedagog\w*|estudant\w*|ldb|estudantes?)\b/.test(
          normalize(body),
        )
      )
        return [];
      const title = String(row.normaNome) + ' · ' + body;
      const result = recordSchemas.content.safeParse({
        type: 'Legislação',
        title: title.length <= 238 ? title : title.slice(0, 235).replace(/\s+\S*$/, '') + '…',
        body,
        summary: body,
        sourceName: 'Senado Federal · Legislação Federal',
        sourceDate: date,
        sourceUrl: 'https://legis.senado.leg.br/norma/' + row.id,
        scope: 'Nacional',
        checkedAt: day,
        automatic: true,
        tags: ['Educação', 'Lei federal'],
        attribution:
          'Ementa oficial do Senado Federal. A data da fonte é a de assinatura. Consulte o texto atualizado e a vigência na origem.',
      });
      return result.success ? [result.data] : [];
    })
    .sort((a, b) => b.sourceDate.localeCompare(a.sourceDate));
}
// Independent from Gemini. Never overwrite existing entries, including withdrawn items.
export function federalSync(db, fetcher) {
  let running = false,
    lastAttempt = 0,
    finished = '';
  return async ({ day, hour }, now) => {
    if (
      hour < 8 ||
      running ||
      finished === day ||
      now - lastAttempt < 3 * 3600000 ||
      !settings(db).features.content
    )
      return;
    const key = 'federal-laws-v1';
    if (db.prepare('SELECT value FROM metadata WHERE key=?').get(key)?.value === day) {
      finished = day;
      return;
    }
    running = true;
    lastAttempt = now;
    try {
      const year = Number(day.slice(0, 4));
      const result = await Promise.allSettled(
        [year, year - 1].map(async (y) =>
          federalLaws(
            await boundedFetch(senateUrl(y), { fetcher, timeout: 12000, maxBytes: 2000000 }),
            y,
            day,
          ),
        ),
      );
      if (!settings(db).features.content) return;
      const existing = db.prepare(
        "SELECT 1 FROM records WHERE kind='content' AND json_extract(data,'$.sourceUrl')=?",
      );
      let added = 0;
      db.exec('BEGIN IMMEDIATE');
      try {
        for (const law of result.flatMap((x) => x.value || [])) {
          if (added >= 6) break;
          if (!existing.get(law.sourceUrl) && saveAutomatic(db, 'content', law, 'senado-federal'))
            added++;
        }
        if (result.every((x) => x.status === 'fulfilled') || added)
          db.prepare('INSERT OR REPLACE INTO metadata(key,value) VALUES(?,?)').run(key, day);
        db.exec('COMMIT');
      } catch (error) {
        db.exec('ROLLBACK');
        throw error;
      }
      if (result.every((x) => x.status === 'fulfilled') || added) finished = day;
      if (result.some((x) => x.status === 'rejected'))
        console.warn('Senado · uma ou mais edições indisponíveis.');
      return added;
    } finally {
      running = false;
    }
  };
}
