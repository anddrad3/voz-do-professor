import './modules/setup-link.js';
import { watchProfile, canLeave, hasEdits } from './modules/profile-guard.js';
import { openSearch, closeSearch } from './modules/header-search.js';
import { applyTheme, resolvedTheme } from './modules/theme.js';
import { hydrateViews } from './modules/views.js';
import { collectTraffic } from './modules/traffic.js';
import { installPhotoEditor } from './modules/photo-editor.js';
const versionsPage = async () => (await import('./modules/versions.js')).versionsPage();
const termsPage = async () => (await import('./modules/transparency.js')).termsPage();
import { installMotion, animateContent, leaveContent } from './modules/motion.js';
import { locateForm } from './modules/location.js';
import './styles.css';
import './redesign.css';
import './portal.css';
import './modules/news-card.css';
import './modules/site-header.css';
import './modules/mobile-rail.css';
import './modules/reading.css';
import './modules/finish.css';
import { installHeader, routeTitle } from './modules/site-header.js';
import { mountPortal, workPage, refreshDiscussion, bootRoom, notFound } from './modules/portal.js';
import {
  state,
  api,
  loadRecords,
  enabled,
  savePrivate,
  invalidateRecords,
  clearLocal,
  locationFilters,
  toggleFavorite,
} from './api.js';
import { h, icon, refreshIcons, toast, dialog, field, empty, fmtDate, arrangeCards } from './ui.js';
import { catalog, detail, exportCalendar, globalSearch } from './modules/catalog.js';
import {
  radar,
  hydrateRadar,
  submitSchoolSearch,
  schoolRegionSelected,
} from './modules/schools.js';
const voice = async () => (await import('./modules/voice.js')).voice();
const survey = async (...a) => (await import('./modules/voice.js')).survey(...a);
const story = async () => (await import('./modules/voice.js')).story();
const withdrawal = async () => (await import('./modules/voice.js')).withdrawal();
const profile = async () => (await import('./modules/profile.js')).profile();
const notifications = profile;
const submitProfile = async (...a) =>
  a[0] === 'local-profile' && (await import('./modules/profile.js')).submitProfile(...a);
const transparency = async () => (await import('./modules/transparency.js')).transparency();
import { jobsPage, submitAssistant, chatAction, hydrateSavedChats } from './modules/assistant.js';
const statisticsPage = async () => (await import('./modules/statistics.js')).statisticsPage();
const setStatisticsPeriod = async (...a) =>
  (await import('./modules/statistics.js')).setStatisticsPeriod(...a);
const exportStatistics = async () => (await import('./modules/statistics.js')).exportStatistics();
const initialRecord = document.querySelector('#main')?.dataset.initialRecord;
if (!location.hash && initialRecord)
  history.replaceState(
    null,
    '',
    import.meta.env.BASE_URL + '#/detalhe/' + encodeURIComponent(initialRecord),
  );
if (!location.hash || /^#\/?inicio$/.test(location.hash))
  history.replaceState(null, '', '#/direitos');
const nav = [
  ['inicio', 'Início', 'house', null],
  ['direitos', 'Direitos e Notícias', 'newspaper', 'content'],
  ['trabalhos', 'Trabalhos', 'briefcase-business', null],
  ['voz', 'Voz do Professor', 'messages-square', 'voice'],
  ['estatisticas', 'Estatísticas', 'chart-pie', 'statistics'],
  ['perfil', 'Minha Sala de Aula', 'chalkboard-user', 'preferences'],
  ['versoes', 'Estatísticas para Nerds', 'clock', 'versions'],
  ['transparencia', 'Transparência', 'shield-check', null],
];
import { audioAction, endPresentation, syncSpeed } from './modules/narrator.js';
let version = 0;
const routeTrail = [location.hash || '#/direitos'];
function theme(value) {
  if (document.startViewTransition && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    const transition = document.startViewTransition(() => setTheme(value));
    transition.ready.catch(() => {});
  } else setTheme(value);
}
function setTheme(value) {
  applyTheme(value);
}
window.addEventListener('voz-theme-changed', ({ detail: value }) => {
  const b = document.querySelector('#theme-toggle');
  b.setAttribute('aria-label', value === 'dark' ? 'Ativar modo claro' : 'Ativar modo escuro');
  b.innerHTML = icon(value === 'dark' ? 'sun' : 'moon');
  refreshIcons();
});
const initialTheme = resolvedTheme();
document.documentElement.dataset.theme = initialTheme;
document.querySelector('#theme-toggle').innerHTML = icon(initialTheme === 'dark' ? 'sun' : 'moon');
document
  .querySelector('#theme-toggle')
  .setAttribute('aria-label', initialTheme === 'dark' ? 'Ativar modo claro' : 'Ativar modo escuro');
const route = () => {
  const [requested = 'direitos', raw = ''] = location.hash.replace(/^#\/?/, '').split('/');
  const area = ['inicio', 'assistente'].includes(requested)
    ? 'direitos'
    : ['concursos', 'radar', 'oportunidades'].includes(requested)
      ? 'trabalhos'
      : requested;
  let id = '';
  try {
    id = decodeURIComponent(raw);
  } catch {}
  return {
    area: area || 'direitos',
    id: area === 'trabalhos' && requested !== area ? requested : id,
  };
};
const mobileView = matchMedia('(width < 1024px)');
mobileView.addEventListener('change', () => {
  const main = document.querySelector('#main');
  main.dataset.view = mobileView.matches ? 'list' : state.view;
  if (main.querySelector('.news-card') && !hasEdits()) void render({ resizing: true });
  else arrangeCards();
});

async function render({ direction = 1, resetScroll = false, scrollTarget, resizing = false } = {}) {
  if (hasEdits() && !(await canLeave())) return;
  const renderStarted = performance.now();
  const revision = ++version;
  const { area, id } = route();
  document.title = routeTitle(area, nav);
  if (state.map) {
    state.map.remove();
    state.map = null;
  }
  // Revalidate switches without holding a route already backed by public configuration.
  // Server endpoints independently enforce disabled tools.
  const freshConfig = api('/config');
  if (!Object.keys(state.config.features).length) state.config = await freshConfig;
  else
    void freshConfig
      .then((next) => {
        const changed = JSON.stringify(next) !== JSON.stringify(state.config);
        state.config = next;
        if (changed && revision === version && !hasEdits()) void render();
      })
      .catch(() => {});
  if (revision !== version) return;
  const any = Object.values(state.config.features).some(Boolean);
  const navigation = document.querySelector('#navigation');
  const menuItems = any
    ? nav
        .filter((n) => !['inicio', 'perfil', 'versoes'].includes(n[0]))
        .filter(
          (n) =>
            !n[3] ||
            enabled(n[3]) ||
            (n[0] === 'perfil' && (enabled('favorites') || enabled('alerts'))),
        )
    : [];
  const markup = menuItems
    .filter(([k]) => k !== 'trabalhos' || ['school', 'opportunity', 'contests'].some(enabled))
    .map(
      ([k, label]) =>
        `<a class="nav-link" title="${label}" href="#/${k}"><canvas width="100" height="100" data-orbit="${k}" aria-hidden="true"></canvas><span>${label}</span><span class="nav-short">${({direitos:'Notícias',trabalhos:'Trabalho',voz:'Relatos',estatisticas:'Dados',transparencia:'Sobre'})[k] || label}</span></a>`,
    )
    .join('');
  if (navigation.dataset.key !== markup) {
    navigation.dataset.key = markup;
    navigation.innerHTML = markup;
    requestAnimationFrame(() => import('./modules/orbits.js').then((m) => m.orbits(navigation)));
  }
  // Conservar os canvases durante a mudança de rota para o toque terminar de animar.
  for (const link of navigation.querySelectorAll('a.nav-link')) {
    const active = link.hash === `#/${area === 'detalhe' ? 'direitos' : area}`;
    link.classList.toggle('active', active);
    if (active) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
  document.querySelector('[data-action="search"]').hidden = !enabled('search');
  document.querySelector('#account-link').hidden = !enabled('members');
  document.querySelector('#theme-toggle').hidden = !enabled('theme');
  document.querySelector('.menu-control').hidden = !any || !enabled('navigation');
  navigation.hidden = !enabled('navigation');
  if (!enabled('viewModes')) state.view = 'grid';
  document.querySelector('.footer').hidden = !any;
  document.querySelector('#environment-note').innerHTML =
    any && state.config.demo
      ? '<div class="demo-note"><span></span>Exemplos identificados nos cards · notícias automáticas mostram sua fonte original</div>'
      : '';
  const main = document.querySelector('#main');
  main.setAttribute('aria-busy', 'true');
  const loadStatus = document.querySelector('#list-status');
  const pending = setTimeout(()=>{
    if (revision===version) loadStatus.textContent='Carregando…';
  },250);
  try {
    let output = '';
    const feature = nav.find((n) => n[0] === area)?.[3] || (area === 'busca' ? 'search' : null);
    if (!any) output = '';
    else if (feature && !enabled(feature) && !(area === 'perfil' && enabled('members')))
      output = empty('Área indisponível', 'Esta ferramenta está desativada no momento.');
    else
      switch (area) {
        case 'bastidores':
          output = enabled('agent')
            ? '<section class="lab" data-cs="skip"><p class="eyebrow">Voz do Professor · Bastidores</p><h1>O palco do Bigode</h1><div id="model-slot"></div><p>Arraste para girar ou escolha uma expressão.</p><div id="plays"></div></section>'
            : notFound();
          break;
        case 'busca':
          output = await globalSearch(id);
          break;
        case 'direitos':
          output = await catalog('content');
          break;
        case 'trabalhos':
          output = await workPage(id);
          break;
        case 'voz':
          output = await voice();
          break;
        case 'estatisticas':
          output = await statisticsPage();
          break;
        case 'perfil':
          output = await profile();
          break;
        case 'alertas':
          output = await notifications();
          break;
        case 'versoes':
          output = await versionsPage();
          break;
        case 'termos':
          output = await termsPage();
          break;
        case 'transparencia':
          output = await transparency();
          break;
        case 'detalhe':
          output = await detail(id);
          if (output === null) output = await survey(id);
          break;
        default:
          output = notFound();
      }
    if (revision !== version) return;
    endPresentation();
    await leaveContent(main, direction);
    if (revision !== version) return;
    if (resetScroll) window.scrollTo({ top: 0, behavior: 'instant' });
    main.innerHTML =
      (any &&
      (!nav.some((n) => n[0] === area) || area === 'versoes') &&
      !output.includes('data-action="back"')
        ? `<a href="#/direitos" class="button ghost small page-back" data-action="back">${icon('arrow-left')}Voltar</a>`
        : '') + output;
    main
      .querySelectorAll('[data-action="geolocate"]')
      .forEach((b) => (b.hidden = !enabled('geolocation')));
    main
      .querySelectorAll('[data-action="citation"]')
      .forEach((b) => (b.hidden = !enabled('citations')));
    main.querySelectorAll('.view-controls').forEach((b) => (b.hidden = !enabled('viewModes')));
    main.dataset.view = mobileView.matches ? 'list' : state.view;
    hydrateSavedChats(main);
    mountPortal(main, area, id, render, { resizing });
    if (area === 'voz' && id === 'novo') {
      history.replaceState(history.state, '', '#/voz');
      void story().catch((error) => toast(error.message));
    }
    watchProfile(main);
    if (main.querySelector('.room-editor'))
      (await import('./modules/profile-editor.js')).bindEditor(main);
    hydrateRadar(main);
    hydrateViews(area === 'trabalhos' ? id || 'radar' : area, id);
    arrangeCards();
    syncSpeed();

    // Measure the final layout before Genie temporarily transforms the page.
    if (scrollTarget)
      (main.querySelector(scrollTarget) || main).scrollIntoView({
        block: 'start',
        behavior: 'instant',
      });
    const entrance = output ? animateContent(main, direction) : null;
    if (scrollTarget) {
      await entrance?.finished.catch(() => {});
      if (revision !== version) return;
      (main.querySelector(scrollTarget) || main).scrollIntoView({
        block: 'start',
        behavior: 'instant',
      });
    }
    document.title = routeTitle(area, nav, main);
    refreshIcons();
  } catch (e) {
    if (revision === version)
      main.innerHTML =
        empty('Não foi possível abrir esta área', e.message) +
        `<button class="button" data-action="retry">Tentar novamente</button>`;
  } finally {
    clearTimeout(pending);
    if (revision === version) {
      loadStatus.textContent='';
      main.removeAttribute('aria-busy');
      performance.clearMeasures('voz-route');
      performance.measure('voz-route', { start: renderStarted, end: performance.now() });
    }
  }
}
document.querySelector('.skip').addEventListener('click', (e) => {
  e.preventDefault();
  const main = document.querySelector('#main');
  main.focus({ preventScroll: true });
  main.scrollIntoView({ block: 'start', behavior: 'instant' });
});
document.addEventListener('click', async (e) => {
  const link = e.target.closest('a[href^="#/"]');
  if (
    link &&
    link.hash === location.hash &&
    !e.defaultPrevented &&
    !e.metaKey &&
    !e.ctrlKey &&
    !e.shiftKey &&
    !e.altKey &&
    !link.target
  ) {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
  }
  const el = e.target.closest('[data-action]');
  if (!el) return;
  e.preventDefault();
  const action = el.dataset.action;
  try {
    if (action === 'home') {
      if (hasEdits() && !(await canLeave())) return;
      state.catalogPage = 1;
      state.filters.content = {};
      document.querySelector('#dialog').close();
      routeTrail.splice(0, routeTrail.length, '#/direitos');
      if (location.hash === '#/direitos') await render({ resetScroll: true });
      else location.hash = '#/direitos';
      return;
    }
    if (
      ['favorite', 'save-chat', 'delete-chat'].includes(action) &&
      !state.vaultReady
    ) {
      toast('Entre na Minha Sala de Aula para salvar.');
      location.hash = '#/perfil';
      return;
    }
    if (await chatAction(action, el.dataset.id)) {
      if (action === 'delete-chat') await render();
      return;
    }
    if (action === 'view') {
      state.view = el.dataset.view === 'list' ? 'list' : 'grid';
      if (state.vaultReady) await savePrivate().catch(() => {});
      await render();
      return;
    }
    if (action === 'back') {
      location.hash =
        routeTrail.length > 1 ? routeTrail.at(-2) : el.getAttribute('href') || '#/direitos';
      return;
    }
    if (action === 'theme') {
      theme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark');
      document
        .querySelectorAll('.google-suggestions')
        .forEach((f) => (f.style.colorScheme = document.documentElement.dataset.theme));
      return;
    }
    if (action === 'theme-system') {
      applyTheme('system');
      toast('Tema acompanha o sistema deste dispositivo.');
      return;
    }
    if (action === 'catalog-page') {
      state.catalogPage = Number(el.dataset.page);
      await render({ scrollTarget: '[data-catalog-results]' });
      return;
    }
    if (action === 'close-dialog') {
      document.querySelector('#dialog').close();
      return;
    }
    if (action === 'retry') {
      await render();
      return;
    }
    if (action === 'search') {
      if (!enabled('search')) return;
      openSearch();
      return;
    }
    if (action === 'favorite') {
      if (!enabled('favorites')) return;
      const id = el.dataset.id;
      await toggleFavorite(id);
      if (state.favorites.has(id)) (await import('./modules/stage.js')).react('love');
      void refreshDiscussion(document.querySelector('#main'));
      document.querySelectorAll('[data-action="favorite"]').forEach((b) => {
        if (b.dataset.id !== id) return;
        const saved = state.favorites.has(id);
        b.setAttribute('aria-pressed', String(saved));
        b.setAttribute('aria-label', saved ? 'Remover dos favoritos' : 'Adicionar aos favoritos');
        b.innerHTML =
          icon(saved ? 'bookmark-check' : 'bookmark') +
          (b.matches('.icon-button,.feed-row button') ? '' : saved ? 'Salvo' : 'Salvar');
      });
      refreshIcons();

      if (route().area === 'perfil') await render();
      return;
    }
    if (action === 'clear-local') {
      clearLocal();
      theme('dark');
      await render();
      toast('Dados locais apagados.');
      return;
    }
    if (action === 'share') {
      if (!/^[a-zA-Z0-9_-]{1,100}$/.test(el.dataset.id)) return toast('Link indisponível.');
      const url = new URL(import.meta.env.BASE_URL+'leitura/'+el.dataset.id, location.origin).href;
      dialog('Compartilhar', `<div class="form-actions"><a class="button primary" href="https://wa.me/?text=${encodeURIComponent(url)}" target="_blank" rel="noopener noreferrer">WhatsApp</a>
        <button type="button" class="button" data-copy-link>Copiar link</button></div>
        <input class="share-link" aria-label="Link da publicação" readonly value="${h(url)}">
        <p role="status" data-copy-status></p>`);
      const box = document.querySelector('#dialog');
      box.querySelector('[data-copy-link]').onclick = async () => {
        const status=box.querySelector('[data-copy-status]');
        try {
          await navigator.clipboard.writeText(url);
          status.textContent='Link copiado.';
        } catch {
          box.querySelector('.share-link').select();
          status.textContent='O navegador impediu a cópia. Copie o link selecionado.';
        }
      };
      return;
    }
    if (action === 'citation') {
      const r = state.records.get(el.dataset.id);
      const text = `${r.sourceName || 'Voz do Professor'}. ${r.title}. ${fmtDate(r.sourceDate)}. ${r.sourceUrl || location.href}. ${r.attribution || ''}`;
      try {
        await navigator.clipboard.writeText(text);
        toast('Referência copiada.');
      } catch {
        dialog('Referência', `<textarea readonly>${h(text)}</textarea>`);
      }
      return;
    }
    if (action === 'audio' || action === 'speed') {
      audioAction(el);
      return;
    }
    if (action === 'content-category') {
      state.catalogPage = 1;
      state.filters.content = { ...locationFilters('content'), type: el.dataset.value };
      if (route().area === 'direitos') await render();
      else location.hash = '#/direitos';
      return;
    }
    if (action === 'clear-filters') {
      state.catalogPage = 1;
      state.filters[el.dataset.kind] = {
        country: '',
        state: '',
        city: '',
        type: state.filters[el.dataset.kind]?.type || '',
      };
      await render();
      return;
    }
    if (action === 'geolocate') {
      if (!navigator.geolocation)
        throw new Error('Localização indisponível; escolha sua cidade manualmente.');
      const form = el.closest('form');
      navigator.geolocation.getCurrentPosition(
        async (p) => {
          try {
            const city = await locateForm(form, p.coords);
            if (form.dataset.form === 'local-profile')
              form.dispatchEvent(new Event('input', { bubbles: true }));
            if (form.dataset.form === 'radar') {
              await schoolRegionSelected(form);
              await render();
            }
            toast(
              `Região sugerida: ${city.city} / ${city.state}. Confira antes de consultar ou salvar. GPS processado somente neste navegador.`,
            );
          } catch (error) {
            toast(error.message);
          }
        },
        () => toast('Localização não autorizada. Você pode escolher a região manualmente.'),
        { enableHighAccuracy: false, timeout: 12000 },
      );
      return;
    }
    if (action === 'calendar-toggle') {
      state.showCalendar = !state.showCalendar;
      await render();
      return;
    }
    if (action === 'month-prev' || action === 'month-next') {
      state.calendarOffset += action === 'month-prev' ? -1 : 1;
      await render();
      return;
    }
    if (action === 'export-calendar') {
      if (enabled('calendar'))
        exportCalendar(
          el.dataset.id ? [state.records.get(el.dataset.id)] : state.currentItems || [],
        );
      return;
    }
    if (action === 'new-suggestion') {
      location.hash = '#/perfil';
      return;
    }
    if (action === 'new-story') {
      await story();
      return;
    }
    if (action === 'withdraw') {
      await withdrawal();
      return;
    }
  } catch (error) {
    toast(error.message);
  }
});
window.addEventListener('voz-session-ended', () => {
  document.querySelector('#dialog')?.close();
  document.querySelector('#dialog-content')?.replaceChildren();
  invalidateRecords();
  document.querySelector('#main')?.replaceChildren();
  void render();
});
document.addEventListener('click', async (e) => {
  const b = e.target.closest('[data-member-action],[data-member-withdraw]');
  if (!b || b.disabled) return;
  if (hasEdits() && !(await canLeave())) return;
  b.disabled = true;
  try {
    if (b.dataset.memberWithdraw) {
      if (!confirm('Retirar a autorização deste relato e remover a publicação do portal?')) return;
      await (
        await import('./modules/member-client.js')
      ).memberRequest('/submissions/' + b.dataset.memberWithdraw + '/withdraw', 'POST', {});
      invalidateRecords();
    } else await (await import('./modules/member-profile.js')).memberAction(b.dataset.memberAction);
    await render();
  } catch (err) {
    toast(err.message);
  } finally {
    b.disabled = false;
  }
});
document.addEventListener('submit', async (e) => {
  const form = e.target.closest('form[data-form]');
  if (!form) return;
  e.preventDefault();
  const type = form.dataset.form,
    v = Object.fromEntries(new FormData(form));
  try {
    if (type.startsWith('member-')) {
      if (form.dataset.busy) return;
      form.dataset.busy = '1';
      const feedback = form.querySelector('[data-feedback]') || document.createElement('p');
      feedback.dataset.feedback = '';
      feedback.setAttribute('role', 'alert');
      feedback.hidden = true;
      form.append(feedback);
      if (e.submitter) e.submitter.disabled = true;
      try {
        if (type === 'member-story') {
          await (await import('./modules/member-submissions.js')).submitStory(form);
          toast('Relato recebido para moderação.');
        } else if (!(await (await import('./modules/member-profile.js')).submitMember(type, form, e.submitter))) return;
        await render();
      } catch (error) {
        feedback.textContent = error.message;
        feedback.hidden = false;
        feedback.scrollIntoView({ block: 'nearest' });
      } finally {
        if (e.submitter) e.submitter.disabled = false;
        delete form.dataset.busy;
      }
      return;
    }
    if (type === 'agent') {
      await (await import('./modules/agent.js')).submitAgent(form);
    } else if (type === 'assistant') {
      state.catalogPage = 1;
      if (e.submitter?.value === 'catalog') {
        const allowed = ['country', 'state', 'city', 'q', 'level', 'network'];
        state.filters[form.dataset.kind] = {
          ...locationFilters(form.dataset.kind),
          ...Object.fromEntries(Object.entries(v).filter(([k]) => allowed.includes(k))),
        };
        await render();
        return;
      }
      await submitAssistant(form, e.submitter);
    } else if (type === 'radar') {
      submitSchoolSearch(form);
      await render();
    } else if (type === 'statistics') {
      await setStatisticsPeriod(form);
      await render();
      if (e.submitter?.value === 'pdf') await exportStatistics();
    } else if (type === 'filter') {
      state.catalogPage = 1;
      state.filters[form.dataset.kind] = v;
      await render();
    } else if (type === 'global-search') {
      if (!v.q.trim()) {
        form.elements.q.focus();
        return;
      }
      closeSearch();
      const dest = '#/busca/' + encodeURIComponent(v.q.trim());
      if (location.hash === dest) await render();
      else location.hash = dest;
    } else if (await submitProfile(type, form, v)) {
      watchProfile(form.closest('main'));
      await render();
    }
  } catch (error) {
    toast(error.message);
  }
});
// Clearing the country resets state/city, preventing invisible conflicting filters.
document.addEventListener(
  'toggle',
  (e) => {
    if (!e.target.matches('.assistant-filter')) return;
    state.expandedFilters ||= new Set();
    if (e.target.open) state.expandedFilters.add(e.target.dataset.filterTopic);
    else state.expandedFilters.delete(e.target.dataset.filterTopic);
  },
  true,
);
document.addEventListener('change', (e) => {
  const form = e.target.closest('form[data-form="filter"], form[data-form="assistant"]');
  if (!form) return;
  if (e.target.name === 'country' && e.target.value !== 'BR') {
    form.elements.state.value = '';
    form.elements.city.value = '';
  }
  if (e.target.name === 'state') form.elements.city.value = '';
});
// A gestão possui página e sessão próprias. O hash é só um atalho.
function openManagement() {
  if (location.hash !== '#/gestao') return false;
  location.replace(import.meta.env.BASE_URL + 'painel');
  return true;
}
window.addEventListener('hashchange', async (event) => {
  if (hasEdits()) {
    history.replaceState(history.state, '', event.oldURL);
    if (!(await canLeave())) return;
    history.replaceState(history.state, '', event.newURL);
  }
  if (openManagement()) return;
  state.catalogPage = 1;
  if (new URL(event.oldURL).hash.split('/')[1] !== location.hash.split('/')[1]) state.filters = {};
  const current = location.hash || '#/direitos';
  const backwards = routeTrail.at(-2) === current;
  if (backwards) routeTrail.pop();
  else if (routeTrail.at(-1) !== current) routeTrail.push(current);
  if (routeTrail.length > 60) routeTrail.shift();
  document.querySelector('#dialog').close();
  window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
  void render({ direction: backwards ? -1 : 1, resetScroll: true });
});
window.addEventListener('pagehide', () => window.speechSynthesis?.cancel());
window.addEventListener('storage', (e) => {
  if (e.key === 'voz-local-v2') location.reload();
});
if (!openManagement()) {
  installHeader(theme);
  bootRoom(render);
  collectTraffic();
  installPhotoEditor();
  installMotion();
  void render().catch((e) => {
    document.querySelector('#main').innerHTML = empty('Servidor indisponível', e.message)+'<button class="button" data-action="retry">Tentar de novo</button>';
  });
}
