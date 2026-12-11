export function subtitle(record) {
  const text = String(record.summary || record.excerpt || record.body || '')
    .replace(/<[^>]*>/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  const sentences = [...new Intl.Segmenter('pt-BR', { granularity: 'sentence' }).segment(text)]
    .map((part) => part.segment.trim())
    .filter((sentence) => /[.!?]$/.test(sentence) && !/(?:…|\.\.\.)$/.test(sentence));
  return (
    sentences.map((s) => s.trim()).find((s) => s.length <= 240 && s.length > 15) ||
    (text.length <= 240 && text && !/[.…]$/.test(text)
      ? text + '.'
      : 'Confira os detalhes e a referência na fonte original.')
  );
}
