import {simpleLanguage} from '../shared/editorial-review.js';
import { publicViewLabel } from './modules/public-views.js';
import { icon as faIcon } from '@fortawesome/fontawesome-svg-core';
import {
  faShareNodes,
  faChalkboardUser,
  faTableCellsLarge,
  faList,
  faScaleBalanced,
  faClock,
  faChartPie,
  faWandMagicSparkles,
  faPlay,
  faClapperboard,
  faImage,
} from '@fortawesome/free-solid-svg-icons';
const faIcons = {
  share: faShareNodes,
  'chalkboard-user': faChalkboardUser,
  'layout-grid': faTableCellsLarge,
  list: faList,
  scale: faScaleBalanced,
  clock: faClock,
  'chart-pie': faChartPie,
  sparkles: faWandMagicSparkles,
  play: faPlay,
  clapperboard: faClapperboard,
  image: faImage,
};
import {
  createIcons,
  House,
  Newspaper,
  MapPinned,
  BriefcaseBusiness,
  MessagesSquare,
  Bell,
  UserRound,
  ShieldCheck,
  Search,
  Sun,
  Moon,
  Settings2,
  Inbox,
  Info,
  ArrowUpRight,
  Mic,
  ArrowUp,
  Network,
  Library,
  BookmarkCheck,
  Bookmark,
  Play,
  Copy,
  Compass,
  SlidersHorizontal,
  CalendarDays,
  MapPin,
  LocateFixed,
  ChevronLeft,
  ChevronRight,
  ArrowLeft,
  ArrowRight,
  CalendarPlus,
  MessageSquarePlus,
  ChartNoAxesCombined,
  Download,
  Printer,
  LogOut,
  Database,
  Fingerprint,
  HeartHandshake,
  Heart,
  Wifi,
  Send,
  Repeat,
  MessageCircle,
  EllipsisVertical,
  ChevronDown,
  UserRoundCheck,
  Plus,
  X,
  Square,
  School,
  Phone,
  Mail,
  Plane,
  Bluetooth,
  Signal,
  LockKeyhole,
  ChevronUp,
  LayoutGrid,
  Camera,
  Trash2,
  Music,
} from 'lucide';
const icons = {
  House,
  Newspaper,
  MapPinned,
  BriefcaseBusiness,
  MessagesSquare,
  Bell,
  UserRound,
  ShieldCheck,
  Search,
  Sun,
  Moon,
  Settings2,
  Inbox,
  Info,
  ArrowUpRight,
  Mic,
  ArrowUp,
  Network,
  Library,
  BookmarkCheck,
  Bookmark,
  Play,
  Copy,
  Compass,
  SlidersHorizontal,
  CalendarDays,
  MapPin,
  LocateFixed,
  ChevronLeft,
  ChevronRight,
  ArrowLeft,
  ArrowRight,
  CalendarPlus,
  MessageSquarePlus,
  ChartNoAxesCombined,
  Download,
  Printer,
  LogOut,
  Database,
  Fingerprint,
  HeartHandshake,
  Heart,
  Wifi,
  Send,
  Repeat,
  MessageCircle,
  EllipsisVertical,
  ChevronDown,
  UserRoundCheck,
  Plus,
  X,
  Square,
  School,
  Phone,
  Mail,
  Plane,
  Bluetooth,
  Signal,
  LockKeyhole,
  ChevronUp,
  LayoutGrid,
  Camera,
  Trash2,
  Music,
};
export const h = (v) =>
  String(v ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
export const icon = (name) =>
  faIcons[name]
    ? faIcon(faIcons[name], {
        attributes: { 'aria-hidden': 'true' },
        classes: ['fa-icon'],
      }).html.join('')
    : `<i data-lucide="${h(name)}" aria-hidden="true"></i>`;
export const refreshIcons = () => {
  createIcons({ icons });
  document.querySelectorAll('[data-fa]').forEach((el) => {
    el.outerHTML = icon(el.dataset.fa);
  });
};
export const viewControls = (ctx) =>
  `<div class="view-controls" role="group" aria-label="Visualização dos cards"><button class="chip ${ctx.view === 'grid' ? 'active' : ''}" data-action="view" data-view="grid" aria-pressed="${ctx.view === 'grid'}">${icon('layout-grid')}Grade</button><button class="chip ${ctx.view === 'list' ? 'active' : ''}" data-action="view" data-view="list" aria-pressed="${ctx.view === 'list'}">${icon('list')}Lista</button></div>`;
export const categoryLabel = (r) =>
  r.kind === 'content'
    ? r.type
    : { story: 'Relato', school: 'Instituição', opportunity: 'Oportunidade', survey: 'Pesquisa' }[
        r.kind
      ] || 'Publicação';
export function relativeTime(value, at = Date.now()) {
  const elapsed = at - Date.parse(value);
  if (!Number.isFinite(elapsed)) return '';
  const days = Math.max(0, Math.floor(elapsed / 86400000));
  if (!days) return 'hoje';
  if (days === 1) return 'há 1 dia';
  if (days < 30) return `há ${days} dias`;
  if (days < 365) return `há ${Math.floor(days / 30)} ${days < 60 ? 'mês' : 'meses'}`;
  const years = Math.floor(days / 365);
  return `há ${years} ${years === 1 ? 'ano' : 'anos'}`;
}
export const publicationAge = (r) =>
  `<p class="publication-age">${icon('clock')}No site ${h(relativeTime(r.firstPublishedAt || r.updatedAt))}${r.sourceDate ? ` · Fonte: ${fmtDate(r.sourceDate)}` : ''}</p>`;
export function viewCounter(r, privateMedia = false) {
  const label =
    privateMedia && r.views != null
      ? Number(r.views).toLocaleString('pt-BR') + ' visualizações'
      : publicViewLabel(r.views);
  return `<span class="small-text muted" data-view-count="${h(r.id)}"${label ? '' : ' hidden'}>${label}</span>`;
}
export const recordImage = (r, { privateMedia = false } = {}) =>
  /^[a-f0-9]{40}\.jpg$/.test(r.image || '') && r.imageCredit
    ? `<figure class="record-image"><div class="record-reveal"><div class="record-reveal-info" aria-hidden="true">${viewCounter(r, privateMedia)}<span data-discussion-stats="${h(r.id)}"></span><small>${h(r.sourceName || 'Fonte original')}</small></div><img src="${import.meta.env?.BASE_URL || '/'}${privateMedia ? 'api/admin/media/' : 'media/'}${r.image}" alt="" loading="lazy" decoding="async" width="800" height="500"><button type="button" data-reveal-photo aria-expanded="false" aria-label="Revelar dados da publicação">Revelar dados</button></div><figcaption>${h(r.imageCredit)}</figcaption></figure>`
    : '';
export { arrangeCards } from './modules/masonry.js';
export const fmtDate = (v) =>
  v
    ? new Intl.DateTimeFormat('pt-BR', { timeZone: 'UTC' }).format(
        new Date(v.length === 10 ? v + 'T12:00:00Z' : v),
      )
    : 'Não informado';
export const money = (v) =>
  v == null
    ? 'Não informada'
    : new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(v);
export const empty = (
  title = 'Nenhum resultado por aqui',
  body = 'Tente ajustar os filtros ou volte depois para acompanhar novas publicações.',
) => `<div class="empty">${icon('inbox')}<h3>${h(title)}</h3><p>${h(body)}</p></div>`;
export const heading = (eyebrow, title, subtitle, actions = '') =>
  `<div class="page-head"><div><div class="eyebrow"><span class="live-dot"></span>${h(eyebrow)}</div><h1>${h(title)}</h1><p>${h(subtitle)}</p></div>${actions}</div>`;
export const notice = (text) => `<div class="notice">${icon('info')}<span>${h(text)}</span></div>`;
export const field = (name, label, value = '', type = 'text', extra = '') =>
  `<label class="field">${h(label)}<input name="${h(name)}" type="${h(type)}" value="${h(value)}" ${extra}></label>`;
export const textarea = (name, label, value = '', extra = '') =>
  `<label class="field wide">${h(label)}<textarea name="${h(name)}" ${extra}>${h(value)}</textarea></label>`;
export const select = (name, label, options, value = '', blank = true) =>
  `<label class="field">${h(label)}<select name="${h(name)}" aria-label="${h(label)}">${blank ? '<option value="">Todos</option>' : ''}${options
    .filter((o) => !blank || (Array.isArray(o) ? o[0] : o) !== 'Todos')
    .map((o) => {
      const [v, t] = Array.isArray(o) ? o : [o, o];
      return `<option value="${h(v)}" ${String(v) === String(value) ? 'selected' : ''}>${h(t)}</option>`;
    })
    .join('')}</select></label>`;
export const check = (name, label, checked = false) =>
  `<label class="check"><input type="checkbox" name="${h(name)}" ${checked ? 'checked' : ''}><span>${h(label)}</span></label>`;
export const safeUrl = (value) => {
  try {
    const u = new URL(value);
    return ['http:', 'https:'].includes(u.protocol) ? h(u.href) : '';
  } catch {
    return '';
  }
};
export const external = (url, label) =>
  safeUrl(url)
    ? `<a class="button" href="${safeUrl(url)}" target="_blank" rel="noopener noreferrer">${h(label)}${icon('arrow-up-right')}</a>`
    : '';
export const detailUrl = (r) => `#/detalhe/${encodeURIComponent(r.id)}`;
export const demo = (r) => (r.demo ? '<span class="badge demo">Demonstração</span>' : '');
// A mistura de tipos é determinada pelos resultados exibidos, inclusive em busca e salvos.
export function recordCards(items, ctx) {
  const mixed = new Set(items.map(categoryLabel)).size > 1;
  return items.map((r) => card(r, ctx, mixed)).join('');
}

function newsCard(r, ctx, mixed) {
  const saved = ctx.favorites.has(r.id);
  const features = ctx.config?.features || {};
  const list = ctx.view === 'list' || globalThis.matchMedia?.('(width < 1024px)').matches;
  const item = h(r.id),
    url = detailUrl(r);
  const hasImage = /^[a-f0-9]{40}\.jpg$/.test(r.image || '') && r.imageCredit;
  const photo = !list
    ? recordImage(r)
    : hasImage
      ? `<figure><a href="${url}" tabindex="-1" aria-hidden="true"><img src="${import.meta.env?.BASE_URL || '/'}media/${r.image}" alt="" width="112" height="112" loading="lazy" decoding="async"></a><figcaption>${h(r.imageCredit)}</figcaption></figure>`
      : '';
  const date = [r.sourceDate, r.firstPublishedAt, r.updatedAt].find(
    (v) => v && Number.isFinite(Date.parse(v)),
  );
  const source = r.sourceName || 'Fonte não informada';
  const dateLabel =
    date &&
    (date === r.sourceDate ? 'Data da fonte' : 'Publicação no portal') + ' · ' + fmtDate(date);
  const summary = r.sourceOnly
    ? ''
    : (r.aiGenerated ? r.body || r.summary : simpleLanguage(r) || r.excerpt || (r.title?.includes(r.body) ? '' : r.body)) || '';
  const direct = !summary && safeUrl(r.sourceUrl);
  const scope = r.scope ? [r.scope, r.state].filter(Boolean).join(' · ') : '';
  const level = r.level && r.level !== 'Todos' ? r.level : '';
  const tags = [...new Set([scope, level, ...(r.tags || [])].filter((t) => t && t !== r.type))];
  if (!tags.length && r.state) tags.push(r.state);
  const aiNote = 'Resumo gerado por IA a partir da fonte';
  const type = categoryLabel(r);
  const views = publicViewLabel(r.views);
  return `<article class="${list ? 'feed-row' : 'card'} news-card" data-record="${item}">
    ${photo}
    <div class="news-origin">
      ${icon(type === 'Legislação' ? 'scale' : 'newspaper')}
      <span class="news-source" title="${h(source)}">${h(source)}</span>
      ${date ? `<time datetime="${h(date)}" title="${h(dateLabel)}">${h(relativeTime(date))}</time>` : ''}
      ${summary && r.aiGenerated ? `<span class="news-ai" role="img" tabindex="0" aria-label="${aiNote}">${icon('sparkles')}</span>` : ''}
      ${demo(r)}
    </div>
    <h3><a href="${url}">${h(r.title)}</a></h3>
    ${summary ? `<p class="news-summary">${h(summary)}</p>` : ''}
    ${
      direct
        ? `<a href="${direct}" class="news-more" target="_blank" rel="noopener noreferrer" aria-label="Ler na fonte: ${h(r.title)}">Ler na fonte${icon('arrow-up-right')}</a>`
        : `<a href="${url}" class="news-more" aria-label="Ler mais sobre ${h(r.title)}">Ler mais${icon('arrow-right')}</a>`
    }
    <footer>
      ${
        tags.length || mixed || views
          ? `<div class="news-tags">
        ${(mixed || list) && type ? `<span class="news-type">${h(type)}</span>` : ''}
        ${tags.map((t) => `<span>${h(t)}</span>`).join('')}
        ${views ? viewCounter(r) : ''}
      </div>`
          : ''
      }
      ${list ? `<span class="feed-meta" data-discussion-stats="${item}"></span>` : ''}
      <div class="news-actions">
      ${features.audio !== false ? `<button data-action="audio" data-id="${item}" aria-label="Ouvir ${h(r.title)}">${icon('play')}Ouvir</button><button data-action="speed" aria-label="Alterar velocidade da leitura" title="Velocidade da leitura">1×</button>` : ''}
      ${features.favorites !== false ? `<button class="icon-button" data-action="favorite" data-id="${item}" aria-pressed="${saved}" aria-label="${saved ? 'Remover dos' : 'Adicionar aos'} favoritos">${icon(saved ? 'bookmark-check' : 'bookmark')}</button>` : ''}
      <button data-action="share" data-id="${item}" aria-label="Compartilhar publicação" title="Compartilhar">${icon('share')}</button>
      <button data-action="citation" data-id="${item}" aria-label="Citar publicação">${icon('copy')}Citar</button>
      </div>
    </footer>
  </article>`;
}

export function card(r, ctx, mixed = false) {
  if (r.kind === 'content') return newsCard(r, ctx, mixed);
  const saved = ctx.favorites.has(r.id);
  const kindIcon = {
    school: 'school',
    opportunity: 'briefcase-business',
    survey: 'messages-square',
    story: 'messages-square',
  }[r.kind];
  const features = ctx.config?.features || {};
  const info =
    r.kind === 'school'
      ? `${r.city} · ${r.state} · ${r.network}`
      : r.kind === 'opportunity'
        ? `${r.discipline} · ${r.city} / ${r.state}`
        : r.sourceName || r.topic;
  return `<article class="card" data-record="${h(r.id)}">${recordImage(r)}<div class="category-row"><span class="tag accent">${icon(kindIcon)}${h(categoryLabel(r))}</span>${r.scope ? `<span class="tag">${h(r.scope)}${r.state ? ' · ' + h(r.state) : ''}</span>` : ''}</div><div class="meta"><span class="source-icon">${icon(kindIcon)}</span><span>${h(info)}</span>${demo(r)}</div>${r.kind === 'story' ? `<div class="tags">${(r.categories || []).map((c) => `<span class="tag">${h(c)}</span>`).join('')}</div>` : ''}${publicationAge(r)}${r.views != null ? `<span class="small-text muted" data-view-count="${h(r.id)}">${r.views.toLocaleString('pt-BR')} visualizações</span>` : ''}${r.aiGenerated ? '<span class="badge">Resumo por IA</span>' : ''}<h3><a href="${detailUrl(r)}">${h(r.title)}</a></h3><p class="body">${h(((r.aiGenerated ? r.body : r.excerpt || r.body) || r.purpose || r.address || '').slice(0, 420))}</p>${r.kind === 'opportunity' ? `<div class="tags"><span class="tag accent">${h(r.situation || 'Consultar prazos')}</span><span class="tag">Até ${fmtDate(r.closes)}</span></div><p class="small-text">Remuneração: ${money(r.salary)} · Disciplina: ${h(r.discipline || "não informada")}</p>` : ''}${r.kind === 'school' ? `<div class="tags"><span class="tag">${h(r.network)}</span>${r.distance != null ? `<span class="tag accent">${h(r.distance)} km</span>` : ''}<span class="tag">${h(r.crosscheck)}</span></div>` : ''}<div class="card-footer"><a class="button small" href="${detailUrl(r)}">${r.kind === 'survey' ? 'Participar' : 'Ver detalhes'}${icon('arrow-up-right')}</a><div class="actions">${features.favorites !== false ? `<button class="icon-button" data-action="favorite" data-id="${h(r.id)}" aria-label="${saved ? 'Remover dos' : 'Adicionar aos'} favoritos" aria-pressed="${saved}">${icon(saved ? 'bookmark-check' : 'bookmark')}</button>` : ''}</div></div></article>`;
}
export function download(name, content, type = 'application/json') {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export function csv(rows) {
  return (
    '\uFEFF' +
    rows
      .map((row) =>
        row
          .map((value) => {
            let text = String(value ?? '');
            if (/^[=+\-@\t\r]/.test(text)) text = "'" + text;
            return '"' + text.replaceAll('"', '""') + '"';
          })
          .join(';'),
      )
      .join('\r\n')
  );
}
export function confirmAction(title, body, label = 'Confirmar') {
  dialog(
    title,
    `${body}<div class="form-actions"><button class="button" data-action="close-dialog" autofocus>Cancelar</button><button class="button primary" data-confirm-action>${h(label)}</button></div>`,
  );
  const modal = document.querySelector('#dialog');
  return new Promise((resolve) => {
    let confirmed = false;
    modal.addEventListener('close', () => resolve(confirmed), { once: true });
    modal.querySelector('[data-confirm-action]').addEventListener(
      'click',
      () => {
        confirmed = true;
        modal.close();
      },
      { once: true },
    );
  });
}
export function dialog(title, body) {
  document.querySelector('#dialog').classList.remove('search-dialog');
  document.querySelector('#dialog-content').innerHTML =
    `<div class="dialog-head"><h2 id="dialog-title">${h(title)}</h2><button data-action="close-dialog" class="icon-button" aria-label="Fechar">${icon('x')}</button></div>${body}`;
  document.querySelector('#dialog').showModal();
  refreshIcons();
}
let toastTimer;
export function toast(text) {
  clearTimeout(toastTimer);
  const box = document.querySelector('#toast');
  box.textContent = text;
  box.hidden = false;
  toastTimer = setTimeout(() => (box.hidden = true), 6000);
}
