import { state, enabled } from '../api.js';
import { h, icon, toast, refreshIcons } from '../ui.js';
import { catalog } from './catalog.js';
import { radar } from './schools.js';
import { refreshMember, syncClassroom, memberRequest } from './member-client.js';
import { dock } from './dock.js';

const login =
  '<svg aria-hidden="true" viewBox="0 0 512 512" width="19" height="19" fill="currentColor"><path d="M352 256 192 96v100H0v120h192v100zM304 32h144q64 0 64 64v320q0 64-64 64H304v-64h144V96H304z"/></svg>';
function account() {
  const el = document.querySelector('#account-link'),
    hour = new Date().getHours();
  const greet =
    hour < 5 ? 'Boa madrugada' : hour < 12 ? 'Bom dia' : hour < 18 ? 'Boa tarde' : 'Boa noite';
  const img = state.profile?.avatar;
  el.innerHTML = state.memberUser
    ? `<span>${greet}</span>${/^data:image\/(png|jpeg|webp);base64,/.test(img) ? `<img alt="" src="${h(img)}">` : icon('user-round')}`
    : login + '<span>Minha Sala de Aula</span>';
  el.classList.toggle('signed', !!state.memberUser);
  el.classList.toggle('expanded', location.hash === '#/perfil');
  refreshIcons();
}
export function bootRoom(render) {
  window.addEventListener('classroom-loaded', account);
  window.addEventListener('voz-session-ended', () => {
    account();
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
        `<a class="chip ${selected[0] === k ? 'active' : ''}" href="#/trabalhos/${k}">${t}</a>`,
    )
    .join('');
  const map = enabled('school') ? await radar() : '';
  const extra =
    selected[0] === 'concursos'
      ? await catalog('contests')
      : selected[0] === 'oportunidades'
        ? `<article class="card"><h2>Vagas em escolas particulares</h2><p>Informe a disciplina e a cidade na barra de IA. Peça vagas com contato e link de candidatura. Confira também os contatos das escolas no mapa.</p><button class="button" data-job-prompt>Procurar vagas privadas</button></article>`
        : '';
  return `<div class="work"><h1>Trabalhos</h1><div class="work-tabs">${buttons}</div>${extra}${map}</div>`;
}

export async function refreshDiscussion(main, detail) {
  const fields = [...main.querySelectorAll('[data-discussion-stats]')];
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
        if (x.id === field.dataset.discussionStats)
          field.textContent = `${x.comments} comentários · ${x.saves} salvamentos`;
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
export function mountPortal(main, area, id, render) {
  account();
  if (area === 'detalhe')
    main.insertAdjacentHTML(
      'beforeend',
      `<section class="card discussion" data-cs="skip" data-discussion="${h(id)}" hidden></section>`,
    );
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
  main.querySelector('[data-country]')?.addEventListener('click', () => {
    state.filters.school = { scope: 'country', state: '', city: '', submitted: true, page: 1 };
    localStorage.removeItem('voz-school-region');
    render();
  });
  main.querySelector('[data-stats-download]')?.addEventListener('click', async () => {
    try {
      await (await import('./statistics.js')).exportStatistics();
    } catch (err) {
      toast(err.message);
    }
  });
  dock(main, area, id, render);
}
