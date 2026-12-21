import { reviewNews } from './news-relevance.js';

// Apply the approved tags on public reads without rewriting editorial records,
// saved copies, statistics or the social media queue.
export function publicTags(record) {
  const decision = reviewNews(record);
  return decision ? { ...record, tags: decision.tags } : record;
}

// Key by the exact record JSON, so edits (including same-day edits) and
// rollbacks are reflected immediately. Only cache published news. No changes
// to the SQLite schema. Bound both count and retained string length.
const maxCharacters = 4 * 1024 * 1024;
export function registerNewsFilter(db) {
  const cache = new Map();
  let characters = 0;
  db.function('visible_news_tags', { deterministic: true, directOnly: true }, (data) => {
    if (cache.has(data)) return cache.get(data);
    const result = reviewNews({ ...JSON.parse(data), kind: 'content' });
    const tags = result?.visible ? JSON.stringify(result.tags) : null;
    const size = data.length + (tags?.length || 0);
    if (size > maxCharacters) return tags;
    while (characters + size > maxCharacters || cache.size >= 4096) {
      const first = cache.keys().next().value;
      characters -= first.length + (cache.get(first)?.length || 0);
      cache.delete(first);
    }
    characters += size;
    cache.set(data, tags);
    return tags;
  });
}
