import { z } from 'zod';
const cache = new Map();
export async function openWorks(query, request = fetch) {
  const q = z
    .string()
    .trim()
    .min(3)
    .max(100)
    .regex(/^[\p{L}\p{M}0-9 ',.-]+$/u)
    .parse(query);
  const key = q.toLocaleLowerCase('pt-BR');
  const hit = cache.get(key);
  if (hit && hit.until > Date.now()) return hit.items;
  const u = new URL('https://api.openalex.org/works');
  u.search = new URLSearchParams({
    search: q,
    per_page: '5',
    select: 'id,display_name,publication_year,doi,authorships',
  });
  const response = await request(u, { signal: AbortSignal.timeout(6000), redirect: 'error' });
  if (!response.ok) throw Error('Fonte externa indisponível.');
  let bytes = 0,
    text = '';
  const decoder = new TextDecoder();
  for await (const part of response.body) {
    if ((bytes += part.length) > 600000) throw Error('Resposta grande demais.');
    text += decoder.decode(part, { stream: true });
  }
  const items = JSON.parse(text + decoder.decode())
    .results.slice(0, 5)
    .filter((w) => /^https:\/\/openalex\.org\/W\d+$/.test(w.id) && w.display_name)
    .map((w) => ({
      title: String(w.display_name).slice(0, 240),
      year: Number.isInteger(w.publication_year) ? w.publication_year : null,
      authors: (w.authorships || [])
        .slice(0, 4)
        .map((a) => a.author?.display_name?.slice(0, 100))
        .filter(Boolean),
      url: /^https:\/\/doi\.org\/10\.\d+\//.test(w.doi) ? w.doi : w.id,
    }));
  if (cache.size >= 60) cache.delete(cache.keys().next().value);
  cache.set(key, { until: Date.now() + 900000, items });
  return items;
}
