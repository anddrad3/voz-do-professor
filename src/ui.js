import { icon as faIcon } from '@fortawesome/fontawesome-svg-core';
import {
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
export const recordImage = (r, { privateMedia = false } = {}) =>
  /^[a-f0-9]{40}\.jpg$/.test(r.image || '') && r.imageCredit
    ? `<figure class="record-image"><div class="record-reveal"><div class="record-reveal-info" aria-hidden="true"><p data-view-count="${h(r.id)}">${r.views == null ? 'Visualizações ainda não informadas' : `${Number(r.views).toLocaleString('pt-BR')} visualizações`}</p><span data-discussion-stats="${h(r.id)}"></span><small>${h(r.sourceName || 'Fonte original')}</small></div><img src="${import.meta.env?.BASE_URL || '/'}${privateMedia ? 'api/admin/media/' : 'media/'}${r.image}" alt="" loading="lazy" decoding="async" width="800" height="500"><button type="button" data-reveal-photo aria-expanded="false" aria-label="Revelar dados da publicação">Revelar dados</button></div><figcaption>${h(r.imageCredit)}</figcaption></figure>`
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
export function card(r, ctx) {
  const saved = ctx.favorites.has(r.id);
  const kindIcon = {
    content: 'newspaper',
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
  if (r.kind === 'content' && ctx.view === 'list') {
    const image = /^[a-f0-9]{40}\.jpg$/.test(r.image || '') && r.imageCredit;
    const item = h(r.id);
    return `<article class="feed-row" data-record="${item}">
      <div class="feed-copy">
        <div class="feed-origin">${h(info || categoryLabel(r))} ${demo(r)}</div>
        <h3><a href="${detailUrl(r)}">${h(r.title)}</a></h3>
        <div class="feed-byline">${publicationAge(r)}<span>${h(categoryLabel(r))}</span>
          ${r.views != null ? `<span data-view-count="${item}">${r.views.toLocaleString('pt-BR')} visualizações</span>` : ''}
        </div>
      </div>
      ${image ? `<figure><a href="${detailUrl(r)}" tabindex="-1" aria-hidden="true"><img src="${import.meta.env?.BASE_URL || '/'}media/${r.image}" alt="" width="84" height="84" loading="lazy" decoding="async"></a><figcaption>${h(r.imageCredit)}</figcaption></figure>` : ''}
      <footer><span class="feed-meta" data-discussion-stats="${item}"></span>
       ${features.audio !== false ? `<button data-action="audio" data-id="${item}" aria-label="Ouvir ${h(r.title)}">${icon('play')}</button>` : ''}
       <button data-action="citation" data-id="${item}" aria-label="Citar publicação">${icon('copy')}</button>
       ${features.favorites !== false ? `<button data-action="favorite" data-id="${item}" aria-pressed="${saved}" aria-label="${saved ? 'Remover dos' : 'Adicionar aos'} favoritos">${icon(saved ? 'bookmark-check' : 'bookmark')}</button>` : ''}
      </footer>
    </article>`;
  }
  return `<article class="card" data-record="${h(r.id)}">${recordImage(r)}<div class="category-row"><span class="tag accent">${icon(r.kind === 'content' && r.type === 'Legislação' ? 'scale' : kindIcon)}${h(categoryLabel(r))}</span>${r.scope ? `<span class="tag">${h(r.scope)}${r.state ? ' · ' + h(r.state) : ''}</span>` : ''}</div><div class="meta"><span class="source-icon">${icon(kindIcon)}</span><span>${h(info)}</span>${demo(r)}</div>${r.kind === 'story' ? `<div class="tags">${(r.categories || []).map((c) => `<span class="tag">${h(c)}</span>`).join('')}</div>` : ''}${publicationAge(r)}${r.views != null ? `<span class="small-text muted" data-view-count="${h(r.id)}">${r.views.toLocaleString('pt-BR')} visualizações</span>` : ''}${r.aiGenerated ? '<span class="badge">Resumo por IA</span>' : ''}<h3><a href="${detailUrl(r)}">${h(r.title)}</a></h3><p class="body">${h(((r.aiGenerated ? r.body : r.excerpt || r.body) || r.purpose || r.address || '').slice(0, 420))}</p>${r.kind === 'opportunity' ? `<div class="tags"><span class="tag accent">${h(r.situation || 'Consultar prazos')}</span><span class="tag">Até ${fmtDate(r.closes)}</span></div><p class="small-text">Remuneração: ${money(r.salary)}</p>` : ''}${r.kind === 'school' ? `<div class="tags"><span class="tag">${h(r.network)}</span>${r.distance != null ? `<span class="tag accent">${h(r.distance)} km</span>` : ''}<span class="tag">${h(r.crosscheck)}</span></div>` : ''}${r.kind === 'content' ? `<div class="tags">${(r.tags || []).map((t) => `<span class="tag">${h(t)}</span>`).join('')}</div>` : ''}<div class="card-footer">${r.kind === 'content' && features.audio !== false ? `<button class="button small" data-action="audio" data-id="${h(r.id)}" aria-label="Ouvir ${h(r.title)}">${icon('play')}<span>Ouvir</span></button>` : `<a class="button small" href="${detailUrl(r)}">${r.kind === 'survey' ? 'Participar' : 'Ver detalhes'}${icon('arrow-up-right')}</a>`}<div class="actions">${features.favorites !== false ? `<button class="icon-button" data-action="favorite" data-id="${h(r.id)}" aria-label="${saved ? 'Remover dos' : 'Adicionar aos'} favoritos" aria-pressed="${saved}">${icon(saved ? 'bookmark-check' : 'bookmark')}</button>` : ''}${r.kind === 'content' ? `<button class="button small ghost" data-action="citation" data-id="${h(r.id)}">${icon('copy')}Citar</button>` : ''}</div></div></article>`;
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
