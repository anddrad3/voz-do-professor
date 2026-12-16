export function excerpts(pages, query = '') {
  const clean = (v) => v.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');
  const words = [...new Set(clean(query).match(/[\p{L}\d]{4,}/gu) || [])].slice(0, 25);
  const lines = [];
  pages.forEach((page, i) => {
    for (const fragment of page.match(/.{1,410}(?:\s|$)/gs) || []) {
      const text = fragment.replace(/\s+/g, ' ').trim();
      if (!text) continue;
      const s = clean(text);
      const score =
        words.reduce((a, w) => a + (s.includes(w) ? 3 : 0), 0) +
        Number(/requisit|licenciatura|taxa|inscri|prova|vagas|remuner|fonte|referencia/.test(s));
      lines.push({ i, score, text });
    }
  });
  return lines
    .sort((a, b) => b.score - a.score)
    .slice(0, 5)
    .sort((a, b) => a.i - b.i)
    .map((r) => '[p. ' + (r.i + 1) + '] ' + r.text)
    .join('\n');
}
