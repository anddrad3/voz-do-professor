import { readFileSync } from 'node:fs';
import { distanceKm, normalize, opportunityStatus } from '../../shared/filter.js';
let municipalities;
function position(city, state) {
  if (!city || !state) return null;
  if (!municipalities) {
    let rows;
    for (const path of ['dist/data/municipios.json', 'public/data/municipios.json']) {
      try {
        rows = JSON.parse(readFileSync(path, 'utf8'));
        break;
      } catch {}
    }
    if (!rows) return null;
    municipalities = new Map(rows.map(([name, uf, a, b]) => [normalize(name) + '|' + uf, [a, b]]));
  }
  return municipalities.get(normalize(city) + '|' + state);
}
export function contestMatch(q, r) {
  const msg = normalize(q.message),
    radius = msg.match(/\b(\d{1,4})\s*(?:km|quilometros?)\b/);
  const salary = msg.match(
    /(?:superior(?:es)? a|mais de|acima de|maior(?:es)? que)\s*(?:r\$\s*)?(\d[\d.]*)/,
  );
  const target = position(r.city, r.state),
    origin = position(q.city, q.state);
  const km = origin && target ? distanceKm(...origin, ...target) : null;
  const status = opportunityStatus(r);
  if (/encerram|terminam|fecham/.test(msg) && /esta semana|nesta semana/.test(msg)) {
    const today = new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' }),
      last = new Date(today + 'T12:00:00Z');
    last.setUTCDate(last.getUTCDate() + ((7 - last.getUTCDay()) % 7));
    if (!r.closes || r.closes < today || r.closes > last.toISOString().slice(0, 10)) return null;
  }
  if (radius && (km == null || km > Number(radius[1]))) return null;
  if (!radius && q.state && r.state && q.state !== r.state) return null;
  if (salary && (!Number.isFinite(r.salary) || r.salary <= Number(salary[1].replaceAll('.', ''))))
    return null;
  if (/inscricoes abertas|inscricao aberta/.test(msg) && status !== 'Inscrições abertas')
    return null;
  if (
    /nao exigem experiencia|sem experiencia/.test(msg) &&
    !/nao exige experiencia|nao (?:e )?necessaria experiencia|sem exigencia de experiencia/.test(
      normalize(r.requirements),
    )
  )
    return null;
  return { status, distanceKm: km == null ? null : Math.round(km * 10) / 10 };
}
