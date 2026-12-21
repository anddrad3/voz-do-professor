import { normalize } from '../../shared/filter.js';
import { minimumScore, directTopicScore, topics, limits } from './news-topics.js';

const plain = (value) =>
  normalize(value)
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
const phrase = (value) => ' ' + plain(value) + ' ';
// Names of exams or ministries alone are not evidence of a school or a career.
const evidence = (value) =>
  phrase(value)
    .replace(/\bexame nacional do ensino medio\b/g, 'enem')
    .replace(/\bministerio da educacao\b/g, 'mec');
function compile(rules) {
  return rules.map((rule) => ({
    ...rule,
    groups: rule.groups.map((terms) => terms.map(phrase)),
  }));
}
const byScore = compile(topics).sort((a, b) => b.score - a.score);
const caps = compile(limits);

function match(rule, text) {
  const terms = [];
  for (const group of rule.groups) {
    const found = group.find((term) => text.includes(term));
    if (!found) return null;
    terms.push(found.trim());
  }
  return { score: rule.score, reason: rule.label, terms };
}

export function scoreNews(item) {
  // Do not let the publisher, a pre-existing tag or an AI guess prove relevance.
  // The delimiter keeps multiword expressions inside a single source field.
  const text = [item.title, item.excerpt, !item.aiGenerated && !item.automatic ? item.body : '']
    .filter(Boolean)
    .map(evidence)
    .join('|');
  let best;
  for (const rule of byScore) {
    best = match(rule, text);
    if (best) break;
  }
  if (!best)
    return {
      score: 0,
      educational: false,
      reason: 'Sem vínculo educacional identificado',
      terms: [],
    };
  for (const rule of caps) {
    if (best.score >= (rule.preserveAt ?? directTopicScore)) continue;
    const limit = match(rule, text);
    if (limit && limit.score <= best.score) return { ...limit, educational: rule.educational };
  }
  return { ...best, educational: true };
}

export function reviewNews(item, threshold = minimumScore) {
  if (!Number.isInteger(threshold) || threshold < 0 || threshold > 100)
    throw new RangeError('O corte deve ser inteiro entre 0 e 100.');
  if (item.kind !== 'content' || item.type !== 'Notícia') return null;
  const result = scoreNews(item);
  const tags = (item.tags || []).filter((tag) => plain(tag) !== 'educacao');
  if (result.educational) tags.unshift('Educação');
  return { ...result, tags, visible: result.score >= threshold };
}
