import { state, enabled } from '../api.js';
import { h, icon, toast, refreshIcons } from '../ui.js';
import { catalog, continueCatalog } from './catalog.js';
import { radar } from './schools.js';
import { refreshMember, syncClassroom, memberRequest } from './member-client.js';
import { dock } from './dock.js';

function account() {
  const el = document.querySelector('#account-link');
  const img = state.profile?.avatar;
  el.innerHTML = state.memberUser
    ? `${/^data:image\/(png|jpeg|webp);base64,/.test(img) ? `<img alt="" src="${h(img)}">` : icon('user-round-check')}`
    : icon('user-round');
  el.classList.toggle('signed', !!state.memberUser);
  el.title = state.memberUser
    ? 'Abrir menu da conta'
    : 'Entrar ou criar conta na Minha Sala de Aula';
  el.setAttribute('aria-label', el.title);
  refreshIcons();
}
export function bootRoom(render) {
  window.addEventListener('classroom-loaded', account);
  window.addEventListener('voz-session-ended', () => {
    account();
    document.querySelector('[data-story-editor]')?.replaceChildren();
    document.querySelector('#companion')?.remove();
    document.querySelector('.owner-panel')?.remove();
  });
  if (location.hash !== '#/perfil')
    refreshMember()
      .then(async (s) => {
        if (!s?.user) return;
        await syncClassroom();
        if (location.hash !== '#/perfil') await render();
      })
      .catch(() => {});
  account();
  let start,
    offset = 0;
  const page = document.querySelector('.shell');
  document.addEventListener(
    'touchstart',
    (e) => {
      start =
        e.touches.length === 1 &&
        !e.target.closest('input,textarea,.leaflet-container,#companion,dialog,.owner-panel')
          ? e.touches[0].clientY
          : null;
    },
    { passive: true },
  );
  document.addEventListener(
    'touchmove',
    (e) => {
      if (start == null || matchMedia('(prefers-reduced-motion:reduce)').matches) return;
      const dy = e.touches[0].clientY - start;
      if (
        (dy < 0 && scrollY + innerHeight >= document.documentElement.scrollHeight - 2) ||
        (dy > 0 && scrollY <= 0)
      ) {
        offset = Math.min(Math.sqrt(Math.abs(dy)) * 3, 44) * Math.sign(dy);
        page.style.translate = '0 ' + offset + 'px';
      } else start = e.touches[0].clientY;
    },
    { passive: true },
  );
  for (const event of ['touchend', 'touchcancel'])
    document.addEventListener(event, () => {
      if (!offset) return;
      page.style.removeProperty('translate');
      page.animate([{ translate: '0 ' + offset + 'px' }, { translate: '0 0' }], {
        duration: 330,
        easing: 'ease-out',
      });
      offset = 0;
    });
}
export const notFound = () =>
  '<article class="card lost"><p class="eyebrow">Erro 404</p><h1>Esta página não existe.</h1><a class="button primary" href="#/direitos">Voltar às notícias</a></article>';
export async function workPage(id) {
  const items = [
    ['radar', 'Escolas', 'school'],
    ['oportunidades', 'Vagas privadas', 'opportunity'],
    ['concursos', 'Concursos públicos', 'contests'],
  ].filter((a) => enabled(a[2]));
  const selected = items.find((a) => a[0] === id) || items[0];
  if (!selected) return notFound();
  const buttons = items
    .map(
      ([k, t]) =>
        `<a class="chip ${selected[0] === k ? 'active' : ''}" href="#/trabalhos/${k}"${selected[0] === k ? ' aria-current="page"' : ''}>${t}</a>`,
    )
    .join('');
  const radarTab = selected[0] === 'radar';
  const map = radarTab ? await radar() : '';
  if (radarTab && map.includes('school-map-stage')) {
    const choices = items
      .slice(1)
      .map(([key, title]) =>
        enabled('ai') && enabled('agent')
          ? `<button type="button" class="chip" data-work-choice="${title}">${icon(key === 'concursos' ? 'calendar-days' : 'briefcase-business')}${title}</button>`
          : `<a class="chip" href="#/trabalhos/${key}">${title}</a>`,
      )
      .join('');
    return `<div class="work atlas" data-cs="skip"><h1 class="sr-only">Trabalhos · Radar de Escolas</h1><div class="work-choices">${choices}<button class="chip" type="button" data-list-schools>${icon('list')}Escolas</button></div>${map}</div>`;
  }
  const contests = selected[0] === 'concursos';
  const search =
    enabled('agent') && enabled('ai')
      ? `<form class="work-query" data-job-prompt="${contests ? 'contests' : 'jobs'}">
    <label>${contests ? 'Concursos públicos' : 'Vagas em escolas particulares'}<input name="subject" maxlength="180" placeholder="Ex. Filosofia em Franca, SP"></label>
    <button class="button primary">${icon('search')} Pesquisar com IA</button></form>`
      : '<p>A pesquisa com IA está desativada.</p>';
  const boards = contests
    ? `<p class="muted">Confira inscrições e retificações nas fontes oficiais.
      A coleta pode ser parcial. <a href="https://concursopublico.ifsp.edu.br/" target="_blank" rel="noopener noreferrer">Concursos do IFSP ↗</a>
      · <a href="https://www.educacao.sp.gov.br/urefranca/editais%20ure/editais" target="_blank" rel="noopener noreferrer">Editais da região de Franca ↗</a></p>`
    : '';
  const extra = radarTab ? '' : search + boards + (contests ? await catalog('contests') : '');
  return `<div class="work"><h1>Trabalhos</h1><nav class="work-tabs" aria-label="Áreas de Trabalhos" data-cs="skip">${buttons}</nav>${extra}${map}</div>`;
}

export async function refreshDiscussion(main, detail, nodes = [main]) {
  const fields = nodes.flatMap((node) => [...node.querySelectorAll('[data-discussion-stats]')]);
  const ids = [
    ...new Set([...(detail ? [detail] : []), ...fields.map((el) => el.dataset.discussionStats)]),
  ].slice(0, 100);
  if (!ids.length || !enabled('content')) return;
  const q = new URLSearchParams(ids.map((k) => ['id', k]));
  if (detail) q.set('read', '1');
  try {
    const res = await fetch(import.meta.env.BASE_URL + 'api/discussion?' + q, {
      cache: 'no-store',
    });
    if (!res.ok) return;
    const { rows, items } = await res.json();
    for (const x of rows)
      for (const field of fields)
        if (x.id === field.dataset.discussionStats) {
          const compact = field.classList.contains('feed-meta');
          field.textContent = [
            (!compact || x.comments > 0) &&
              `${x.comments} ${x.comments === 1 ? 'comentário' : 'comentários'}`,
            (!compact || x.saves > 0) &&
              `${x.saves} ${x.saves === 1 ? 'salvamento' : 'salvamentos'}`,
          ]
            .filter(Boolean)
            .join(' · ');
        }
    if (!detail) return;
    const el = main.querySelector('[data-discussion]');
    const row = rows.find((x) => x.id === detail);
    if (!detail || el?.dataset.discussion !== detail || !row) return;
    el.innerHTML = `<h2>Comentários (${row.comments})</h2><p class="muted">${row.saves} salvamentos · Os comentários são públicos após revisão. Não inclua dados pessoais.</p>${state.memberUser ? '<form class="stack"><textarea name="body" required minlength="4" maxlength="800" aria-label="Seu comentário" placeholder="Compartilhe uma experiência ou faça uma pergunta…"></textarea><button class="button primary">Enviar para revisão</button></form>' : '<a class="button" href="#/perfil">Entre para comentar</a>'}${items.map((item) => `<article><small>${new Date(item.created_at).toLocaleDateString('pt-BR')}</small><p>${h(item.body)}</p></article>`).join('')}`;
    el.hidden = false;
    el.querySelector('form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      e.stopPropagation();
      const form = e.currentTarget;
      form.querySelector('button').disabled = true;
      try {
        await memberRequest('/comment', 'POST', { record: detail, body: form.elements.body.value });
        form.reset();
        toast('Comentário enviado para revisão.');
      } catch (err) {
        toast(err.message);
      } finally {
        form.querySelector('button').disabled = false;
      }
    });
  } catch {
    if (detail) {
      const el = main.querySelector('[data-discussion]');
      if (el) {
        el.hidden = false;
        el.textContent = 'Comentários indisponíveis no momento.';
      }
    }
  }
}
export function mountPortal(main, area, id, render, { resizing = false } = {}) {
  account();
  if (area === 'detalhe')
    main.insertAdjacentHTML(
      'beforeend',
      `<section class="card discussion" data-cs="skip" data-discussion="${h(id)}" hidden></section>`,
    );
  const atlas = main.querySelector('.atlas');
  if (atlas) {
    const map = atlas.querySelector('.school-map-card');
    const results = atlas.querySelector('#school-results');
    const list = document.createElement('div');
    list.className = 'atlas-list';
    atlas.append(list);
    list.append(map.querySelector('.map-caption'), results);
    map.prepend(atlas.querySelector('.school-filters'), atlas.querySelector('.work-choices'));
  }
  continueCatalog(main);
  void refreshDiscussion(main, area === 'detalhe' ? id : null);
  const panel = main.querySelector('.owner-panel');
  if (panel && state.owner) {
    main.querySelector('[data-owner-visibility]').onchange = (e) => {
      panel.hidden = !e.target.checked;
      panel.open = false;
      panel.querySelector('iframe')?.remove();
      localStorage.setItem('voz-management', panel.hidden ? 'hidden' : 'show');
    };
    panel.ontoggle = () => {
      if (panel.open && !panel.hidden && !panel.querySelector('iframe'))
        panel.insertAdjacentHTML(
          'beforeend',
          `<iframe src="${import.meta.env.BASE_URL}api/sala/gestao" title="Gestão privada"></iframe>`,
        );
    };
  }
  main
    .querySelector('[data-list-schools]')
    ?.addEventListener('click', () =>
      main.querySelector('#school-results')?.scrollIntoView({ block: 'start' }),
    );
  main.querySelector('[data-country]')?.addEventListener('click', () => {
    state.filters.school = { scope: 'country', state: '', city: '', submitted: true, page: 1 };
    localStorage.removeItem('voz-school-region');
    render();
  });
  for (const download of main.querySelectorAll('[data-stats-download]'))
    download.addEventListener('click', async () => {
      try {
        await (await import('./statistics.js')).exportStatistics();
      } catch (err) {
        toast(err.message);
      }
    });
  // A troca entre grade e lista por largura não deve recriar o formulário nem perder o rascunho.
  const sameCatalog =
    ['direitos', 'busca'].includes(area) &&
    document.getElementById('companion')?.dataset.page === area;
  if (!resizing || !sameCatalog) dock(main, area, id, render);
}
