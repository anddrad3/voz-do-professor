import { h, icon, refreshIcons } from '../ui.js';
import './instagram-phone.css';
import { phoneSystem } from './instagram-phone-controls.js';
import { isInstagramReel, filterInstagramPosts } from '../../shared/instagram-presentation.js';
const profileUrl = 'https://www.instagram.com/voz.professor/';
const api = import.meta.env.BASE_URL + 'api/admin/instagram/';
const date = (v) => (v ? new Date(v).toLocaleString('pt-BR') : 'Ainda não publicado');
const number = (v) => (Number.isFinite(v) ? v.toLocaleString('pt-BR') : '—');
const link = (url, text, extra = '') =>
  /^https:\/\/www\.instagram\.com\//.test(url || '')
    ? `<a href="${h(url)}" target="_blank" rel="noopener noreferrer" ${extra}>${text}</a>`
    : '';
let cleanup = () => {};
export function stopInstagramPhone() {
  cleanup();
  cleanup = () => {};
}
export function phoneShell() {
  return `<section class="card ig-preview-section"><div><div class="meta">Seu perfil, em perspectiva</div><h2>Seu Instagram no painel</h2><p>Perfil e posts oficiais atualizados a cada 15 minutos. As interações de demonstração não alteram a conta.</p></div><div id="instagram-phone" class="ig-phone" aria-label="Prévia do perfil do Instagram"><p class="ig-loading">Carregando perfil oficial…</p></div></section>`;
}
export async function mountInstagramPhone(request) {
  stopInstagramPhone();
  const root = document.querySelector('#instagram-phone');
  if (!root) return;
  let disposed = false,
    snapshot,
    queue = [],
    state,
    mode = 'published',
    feed = false,
    error = '',
    selectedId = '',
    scroll = 0;
  const likes = new Set(),
    saves = new Set();
  let clockTimer,
    refreshTimer,
    lastPhotoTap,
    profileScroll = 0;
  const system = phoneSystem(root);
  cleanup = () => {
    disposed = true;
    system.destroy();
    clearInterval(clockTimer);
    clearInterval(refreshTimer);
    root.removeEventListener('click', click);
  };
  const profile = () => snapshot?.profile || {};
  const avatar = () =>
    profile().profile_picture_url
      ? `${api}media/avatar/image`
      : `${import.meta.env.BASE_URL}instagram-profile.jpg`;
  const photo = (p) =>
    p.queued
      ? p.asset
        ? `${api}${encodeURIComponent(p.id)}/image`
        : ''
      : `${api}media/${encodeURIComponent(p.id)}/image`;
  function posts() {
    if (mode === 'queue')
      return queue
        .filter((q) => q.status !== 'published')
        .map((q) => ({ ...q, queued: true, title: q.payload.title }));
    return filterInstagramPosts(
      (snapshot?.posts || []).map((p) => {
        const q = queue.find((q) => q.media_id === p.id);
        const metrics = state?.metrics?.posts?.find((m) => m.id === q?.id) || {};
        return {
          ...p,
          ...metrics,
          id: p.id,
          official: p,
          job: q,
          title: p.caption?.split('\n')[0] || 'Publicação',
        };
      }),
      mode,
    );
  }
  function planned(p) {
    if (!state?.enabled || state.mode !== 'api') return 'Automação pausada / exportação';
    if (['review', 'uncertain', 'confirmed-unresolved'].includes(p.status) || p.attempts >= 5)
      return 'Aguarda revisão';
    if (p.planned_at) return date(p.planned_at) + ' (planejamento inicial)';
    // An estimate, never a claim that the provider guarantees this slot.
    const latest = Math.max(
      0,
      ...queue.filter((q) => q.status === 'published').map((q) => Date.parse(q.updated_at)),
    );
    let at = Math.max(Date.now(), p.next_at || 0, latest + state.intervalMinutes * 60000);
    const ahead = queue.filter(
      (q) =>
        q.status !== 'published' &&
        q.publication_seq < p.publication_seq &&
        ['identified', 'scheduled', 'failed', 'preparing'].includes(q.status) &&
        q.attempts < 5,
    ).length;
    at += ahead * state.intervalMinutes * 60000;
    let local = new Date(at - 3 * 3600000);
    if (local.getUTCHours() >= state.endHour) {
      local.setUTCDate(local.getUTCDate() + 1);
      local.setUTCHours(state.startHour, 0, 0, 0);
    } else if (local.getUTCHours() < state.startHour) local.setUTCHours(state.startHour, 0, 0, 0);
    return date(local.getTime() + 3 * 3600000) + ' (estimativa)';
  }
  function controls(p) {
    const id = h(p.id);
    return `<div class="ig-post-actions"><button data-phone="like" data-id="${id}" class="${likes.has(p.id) ? 'liked' : ''}" aria-label="Curtir apenas nesta prévia" aria-pressed="${likes.has(p.id)}">${icon('heart')}</button><span title="Comentários oficiais">${icon('message-circle')}<small>${number(p.comments_count)}</small></span><span title="Compartilhamentos oficiais; republicações não disponíveis nesta conexão">${icon('repeat')}<small>${number(p.shares)}</small></span><button data-phone="share" data-id="${id}" aria-label="Compartilhar link">${icon('send')}</button><button data-phone="save" data-id="${id}" class="ig-save ${saves.has(p.id) ? 'saved' : ''}" aria-label="Salvar apenas nesta prévia" aria-pressed="${saves.has(p.id)}">${icon('bookmark')}</button></div>`;
  }
  function postCard(p) {
    const image = photo(p),
      download = p.queued
        ? p.asset
          ? `${api}${encodeURIComponent(p.id)}/image`
          : null
        : `${api}media/${encodeURIComponent(p.id)}/image?download=1`;
    const job = p.queued ? p : p.job;
    const video = job?.asset?.endsWith('.mp4') ? `${api}${encodeURIComponent(job.id)}/video` : '';
    return `<article class="ig-post" data-post="${h(p.id)}"><header><button class="ig-post-author" data-phone="home" aria-label="Ver perfil de voz.professor"><img src="${avatar()}" alt="" width="32" height="32"><strong>voz.professor</strong></button><span class="ig-spacer"></span><button data-phone="options" data-id="${h(p.id)}" aria-label="Opções da publicação">${icon('ellipsis-vertical')}</button></header>${video ? `<video class="ig-post-photo" controls playsinline preload="none" poster="${h(image)}" src="${h(video)}" aria-label="Reel de ${h(p.title)}"></video>` : image ? `<div class="ig-photo-wrap"><img class="ig-post-photo" src="${h(image)}" loading="lazy" alt="${h(p.title)}"><span class="ig-like-burst" aria-hidden="true">♥</span></div>` : '<div class="ig-pending-image">Imagem será gerada pela automação</div>'}${controls(p)}${p.queued ? `<div class="ig-queue-meta"><strong>${h(p.status)}</strong><p>${p.attempts} tentativas · Previsto: ${h(planned(p))}</p>${p.error ? `<p>${h(p.error)}</p>` : ''}</div>` : `<p class="ig-counts"><strong>${number(p.like_count)} curtidas</strong> · ${number(p.views)} visualizações<br>${number(p.saved)} salvamentos · Republicações: indisponíveis</p>`}<p class="ig-caption"><button class="ig-caption-author" data-phone="home"><strong>voz.professor</strong></button> ${h(p.caption || p.payload?.summary || p.title)}</p><div class="ig-post-detail"><p>${p.queued ? `Criado na fila: ${h(date(p.created_at))}` : `Publicado: ${h(date(p.timestamp || p.job?.updated_at))}`}</p>${!p.queued && p.job ? `<p>Entrou na fila: ${h(date(p.job.created_at))}</p><p>Planejado: ${p.job.planned_at ? h(date(p.job.planned_at)) : 'Não registrado nesta versão anterior'}</p>` : ''}${p.queued ? `<p>Próxima tentativa mínima: ${p.next_at ? h(date(p.next_at)) : 'Quando chegar sua vez na janela'}</p>` : ''}<div class="ig-links">${download ? `<a href="${h(download)}" download>Baixar JPEG</a>` : ''}${video ? `<a href="${h(video)}?download=1" download>Baixar Reel MP4</a>` : ''}${link(p.permalink, 'Abrir publicação original')}</div><div class="ig-post-options" hidden><p>Para editar a legenda ou arquivar este post, use o Instagram. A API oficial desta conexão não oferece essas operações.</p>${link(p.permalink || profileUrl, 'Gerenciar no Instagram')}</div></div></article>`;
  }
  function paint() {
    if (disposed || !root.isConnected) return;
    lastPhotoTap = null;
    const p = profile(),
      items = posts();
    root.querySelectorAll('video').forEach((video) => video.pause());
    root.innerHTML = `${system.status()}<div class="ig-app"><header class="ig-top">${feed ? `<button data-phone="back" aria-label="Voltar ao perfil">${icon('arrow-left')}</button>` : `<button class="ig-decorative" aria-label="Adicionar (ilustrativo)" aria-disabled="true">${icon('plus')}</button>`}<strong>${feed ? (mode === 'queue' ? 'Fila de publicações' : 'Publicações') : link(profileUrl, 'voz.professor ' + icon('chevron-down'))}</strong><button aria-label="Menu ilustrativo" aria-disabled="true" class="ig-decorative">${icon('ellipsis-vertical')}</button></header><div class="ig-screen">${
      feed
        ? items
            .filter((item) => String(item.id) === selectedId)
            .map(postCard)
            .join('')
        : `<div class="ig-profile"><div class="ig-profile-top"><div class="ig-avatar"><img src="${avatar()}" width="84" height="84" alt="Foto de perfil do Instagram"><span aria-hidden="true">+</span></div><div><strong>${number(p.media_count)}</strong><span>posts</span></div><div><strong>${number(p.followers_count)}</strong><span>seguidores</span></div><div><strong>1</strong><span>seguindo</span></div></div><strong>${h(p.name || 'Voz do Professor | Notícias')}</strong><p class="ig-bio">${h(p.biography || 'Aguardando leitura da bio oficial.')}</p><a class="ig-site-link" href="${import.meta.env.BASE_URL}" target="_blank" rel="noopener">Voz do Professor · acessar portal</a><div class="ig-profile-buttons"><button data-phone="edit">Editar perfil</button><button data-phone="archives">Ver arquivados</button></div><div class="ig-story" aria-label="Novo story (ilustrativo)"><span>${icon('plus')}</span><small>Novo</small></div></div><div class="ig-tabs" role="tablist"><button role="tab" aria-selected="${mode === 'published'}" data-phone="published">${icon('layout-grid')}<span>Publicados</span></button><button role="tab" aria-selected="${mode === 'images'}" data-phone="images">${icon('image')}<span>Imagens</span></button><button role="tab" aria-selected="${mode === 'reels'}" data-phone="reels">${icon('clapperboard')}<span>Reels</span></button><button role="tab" aria-selected="${mode === 'queue'}" data-phone="queue">${icon('clock')}<span>Fila de publicações</span></button></div>${mode === 'archives' ? `<div class="ig-note"><h3>Itens arquivados</h3><p>A Meta não disponibiliza os arquivados nesta API. Um post ausente da lista não significa que foi arquivado.</p>${link(profileUrl, 'Abrir o perfil no Instagram')}</div>` : `<div class="ig-photo-grid">${items.map((p) => `<button data-phone="open" data-id="${h(p.id)}" aria-label="Abrir ${h(p.title)}">${photo(p) ? `<img src="${h(photo(p))}" alt="${h(p.title)}" loading="lazy">` : `<span>${h(p.title)}</span>`}${isInstagramReel(p) ? `<span class="ig-reel-badge" aria-label="Reel">${icon('play')}</span>` : ''}${p.queued ? `<small>${h(p.status)}</small>` : ''}</button>`).join('') || '<p class="ig-note">Nenhum item disponível nesta lista.</p>'}</div>`}`
    }</div><nav class="ig-bottom" aria-label="Perfil na prévia"><button data-phone="home" aria-label="Voltar ao perfil"><img src="${import.meta.env.BASE_URL}logo.png" width="28" height="28" alt="Voz do Professor"></button></nav><p class="ig-phone-notice" role="status">${h(error || (snapshot?.updatedAt ? `Leitura oficial: ${date(snapshot.updatedAt)}${snapshot.hasMore ? ' · 50 posts recentes' : ''}` : 'Aguardando leitura oficial'))}</p></div>${system.panel()}`;
    refreshIcons();
    clockTick();
    const screen = root.querySelector('.ig-screen');
    screen.scrollTop = feed ? 0 : scroll;
    system.sync();
    if (feed) root.querySelector('[data-phone="back"]')?.focus({ preventScroll: true });
  }

  function clockTick() {
    const t = root.querySelector('[data-device-clock]');
    if (t)
      t.textContent = new Date().toLocaleTimeString('pt-BR', {
        hour: '2-digit',
        minute: '2-digit',
      });
  }
  function setLike(article, liked) {
    const id = article.dataset.post;
    liked ? likes.add(id) : likes.delete(id);
    const button = article.querySelector('[data-phone="like"]');
    button.classList.toggle('liked', liked);
    button.setAttribute('aria-pressed', String(liked));
    if (!liked) return;
    const heart = article.querySelector('.ig-like-burst');
    if (!heart) return;
    heart.getAnimations().forEach((animation) => animation.cancel());
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    heart.animate(
      reduced
        ? [{ opacity: 0 }, { opacity: 1 }, { opacity: 0 }]
        : [
            { opacity: 0, transform: 'translate(-50%,-50%) scale(.3)' },
            { opacity: 1, transform: 'translate(-50%,-50%) scale(1.2)' },
            { opacity: 0, transform: 'translate(-50%,-50%) scale(1)' },
          ],
      { duration: reduced ? 180 : 650 },
    );
  }
  async function click(e) {
    const photo = e.target.closest('.ig-photo-wrap');
    if (photo) {
      const article = photo.closest('[data-post]');
      const now = performance.now();
      // Clicks are also emitted for taps, but not for a touch scrolling gesture.
      if (
        lastPhotoTap?.article === article &&
        now - lastPhotoTap.at <= 400 &&
        Math.hypot(e.clientX - lastPhotoTap.x, e.clientY - lastPhotoTap.y) <= 24
      ) {
        setLike(article, true); // A double tap likes; it never removes the like.
        lastPhotoTap = null;
      } else lastPhotoTap = { article, at: now, x: e.clientX, y: e.clientY };
      return;
    }
    lastPhotoTap = null;
    const b = e.target.closest('[data-phone]');
    if (!b) return;
    const action = b.dataset.phone,
      id = b.dataset.id;
    scroll = root.querySelector('.ig-screen')?.scrollTop || 0;
    if (action === 'like') {
      setLike(b.closest('[data-post]'), !likes.has(id));
      return;
    }
    if (action === 'save') {
      const set = saves;
      set.has(id) ? set.delete(id) : set.add(id);
      b.classList.toggle('saved', set.has(id));
      b.setAttribute('aria-pressed', String(set.has(id)));
      return;
    }
    if (action === 'options') {
      const panel = b.closest('article').querySelector('.ig-post-options');
      panel.hidden = !panel.hidden;
      return;
    }
    if (action === 'share') {
      const p = posts().find((p) => p.id === id);
      const url = p?.permalink || profileUrl;
      try {
        if (navigator.share) await navigator.share({ title: 'Voz do Professor', url });
        else {
          await navigator.clipboard.writeText(url);
          error = 'Link copiado.';
        }
      } catch {}
      root.querySelector('.ig-phone-notice').textContent = error;
      return;
    }
    if (action === 'edit') {
      error =
        'Bio, nome e arquivamento são editados no Instagram: a API não oferece essas alterações.';
      window.open('https://www.instagram.com/accounts/edit/', '_blank', 'noopener,noreferrer');
      paint();
      return;
    }
    if (action === 'open') {
      profileScroll = scroll;
      feed = true;
      selectedId = id;
    } else {
      likes.clear();
      saves.clear();
      feed = false;
      selectedId = '';
      scroll = action === 'back' ? profileScroll : 0;
      if (['published', 'images', 'reels', 'queue', 'archives'].includes(action)) mode = action;
      if (action === 'home') mode = 'published';
    }
    paint();
    if (action === 'open') root.scrollIntoView({ block: 'start', behavior: 'instant' });
  }
  async function load() {
    try {
      const [p, d] = await Promise.all([
        request('/instagram/profile'),
        request('/instagram?page=1'),
      ]);
      if (disposed) return;
      snapshot = p;
      queue = d.queue;
      state = d.state;
      error = p.error || '';
      if (!feed) paint();
    } catch {
      if (!disposed) {
        error = 'Não foi possível atualizar a prévia. Os controles da automação continuam abaixo.';
        paint();
      }
    }
  }
  root.addEventListener('click', click);
  await load();
  if (disposed) return;
  clockTimer = setInterval(clockTick, 10000);
  refreshTimer = setInterval(() => {
    if (!document.hidden) void load();
  }, 60000);
  void request('/instagram/profile/refresh', {})
    .then(() => {
      if (!disposed) void load();
    })
    .catch(() => {});
}
