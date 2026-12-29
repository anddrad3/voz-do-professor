import { h } from '../ui.js';
const fmt = (n) => (Number.isFinite(n) ? n.toLocaleString('pt-BR') : 'Indisponível');
const month = (m) =>
  new Date(m + '-01T12:00:00Z').toLocaleDateString('pt-BR', { month: 'short', year: 'numeric' });
const metric = (n, title, note) =>
  `<div><strong>${fmt(n)}</strong><span>${h(title)}</span><small>${h(note)}</small></div>`;
const podium = (items) =>
  items
    .slice(0, 3)
    .map(({ label, value }) => `<li><span>${h(label)}</span><b>${fmt(value)}</b></li>`)
    .join('');
function social(r) {
  const ig = r.instagram,
    feed = r.impact?.feed;
  const posts = ig?.posts || [];
  const indicators = [];
  if (Number.isFinite(ig?.followers)) indicators.push(metric(ig.followers, 'seguidores', ig.day));
  for (const [field, label] of [
    ['likes', 'curtidas'],
    ['comments', 'comentários'],
  ]) {
    const m = feed?.[field];
    if (m) indicators.push(metric(m.sum, label, `${m.samples} posts do período · ${feed.day}`));
  }
  for (const [field, label] of [
    ['views', 'visualizações'],
    ['shares', 'compartilhamentos'],
    ['reach', 'maior alcance de um post'],
  ]) {
    const values = posts.map((p) => p[field]).filter(Number.isFinite);
    if (values.length)
      indicators.push(
        metric(
          field === 'reach' ? Math.max(...values) : values.reduce((a, b) => a + b, 0),
          label,
          `${values.length} posts medidos · ${ig.day}`,
        ),
      );
  }
  return indicators.length
    ? `<section class="impact-social"><p class="meta">Instagram · @voz.professor</p><h2>Além do portal</h2><div>${indicators.join('')}</div><p>Dados acumulados da amostra mais recente no intervalo. Cada indicador pode cobrir posts diferentes. Alcance é medido por publicação, sem somar públicos sobrepostos.</p></section>`
    : '';
}
export function impactPage(r) {
  const listing =
    r.listing &&
    (!r.category ||
      ['Notícia', 'Legislação', 'Conselho de educação', 'Plano de carreira'].includes(r.category))
      ? r.listing
      : null;
  const timeline = listing?.timeline || r.timeline;
  const summary = listing
    ? listing.types
        .map(
          ({ label, value }) =>
            fmt(value) +
            ' ' +
            (value === 1
              ? label.toLowerCase()
              : { Legislação: 'legislações', Notícia: 'notícias' }[label] || label),
        )
        .join(' · ')
    : '';
  const peak = Math.max(1, ...timeline.map((m) => m.value));
  const stories = r.storyCategories || [],
    topics = r.queryTopics || [],
    news = r.impact?.news || [];
  const chart = timeline
    .map(
      (m) =>
        `<span style="--amount:${Math.round((m.value / peak) * 100)}%" title="${h(month(m.label))} · ${fmt(m.value)}"><i></i></span>`,
    )
    .join('');
  return `<section class="impact" aria-label="Retrato da comunidade" data-cs="none">
 <div class="impact-cover"><div><p class="meta">${h(month(r.from))} — ${h(month(r.to))} · ${h(r.state || 'Brasil')}${r.category ? ' · ' + h(r.category) : ''}</p><strong>${fmt(listing?.total ?? r.total)}</strong><h2>${listing ? 'em Direitos e Notícias' : 'publicações na seleção'}</h2><p>${listing ? h(summary || 'Nenhuma publicação na listagem neste período.') : 'Publicações do acervo que correspondem aos filtros.'}</p>${listing ? '<p>Acervo completo na seleção: ' + fmt(r.total) + ' publicações. Inclui itens fora do filtro editorial e outras categorias.</p>' : ''}</div>
 <div><h3>Ritmo de publicação</h3><div class="impact-columns" aria-hidden="true">${chart}</div><p class="impact-range"><span>${h(month(r.from))}</span><span>${h(month(r.to))}</span></p><details><summary>Ver valores mensais</summary><ul>${timeline.map((m) => `<li>${h(month(m.label))}<b>${fmt(m.value)}</b></li>`).join('')}</ul></details></div></div>
 <div class="impact-read"><div><p class="meta">Leituras no portal</p><strong data-impact-views>${fmt(r.views?.total)}</strong><h2>visualizações de páginas</h2><p>Todo o portal no período, independentemente dos filtros de estado e categoria. Uma pessoa pode ler mais de uma vez.</p></div>
 ${news.length ? `<div><h3>Notícias mais lidas</h3><p>Por visualizações no intervalo, inclusive de matérias anteriores.</p><ol>${news.map((n) => `<li><a href="#/detalhe/${encodeURIComponent(n.id)}">${h(n.title)}</a><b>${fmt(n.reads)}</b></li>`).join('')}</ol></div>` : ''}</div>
 ${stories.length || topics.length ? `<div class="impact-themes">${stories.length ? `<div><h2>O que os professores relatam</h2><p>Um relato pode aparecer em até cinco temas.</p><ol>${podium(stories)}</ol></div>` : ''}${topics.length ? `<div><h2>Assuntos procurados na IA</h2><p>Apenas temas com cinco ou mais consultas.</p><ol>${podium(topics)}</ol></div>` : ''}</div>` : ''}
 ${social(r)}<p class="muted">Esses registros mostram circulação e participação. Não medem pessoas únicas nem comprovam mudanças nas condições de ensino.</p></section>`;
}
