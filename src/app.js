import { applyTheme, resolvedTheme } from './modules/theme.js';
import { installTermsGate } from './modules/terms-gate.js';
import { hydrateViews } from './modules/views.js';
import { collectTraffic } from './modules/traffic.js';
import { installPhotoEditor } from './modules/photo-editor.js';
const versionsPage = async () => (await import('./modules/versions.js')).versionsPage();
const termsPage = async () => (await import('./modules/transparency.js')).termsPage();
import { greeting } from './modules/personalization.js';
import { installMotion, animateContent, leaveContent } from './modules/motion.js';
import { enhanceNavigation, toggleMenu } from './modules/navigation.js';
import { renderMobileNavigation } from './modules/mobile-navigation.js';
import { locateForm } from './modules/location.js';
import './styles.css';
import './redesign.css';
import {
  state,
  api,
  loadRecords,
  enabled,
  savePrivate,
  invalidateRecords,
  clearLocal,
  localAlerts,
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
  ['radar', 'Radar de Escolas', 'map-pinned', 'school'],
  ['oportunidades', 'Oportunidades', 'briefcase-business', 'opportunity'],
  ['concursos', 'Concursos públicos', 'calendar-days', 'contests'],
  ['voz', 'Voz do Professor', 'messages-square', 'voice'],
  ['mapa', 'Mapa do conhecimento', 'network', 'knowledge'],
  ['academia', 'Hub acadêmico', 'library', 'academic'],
  ['estatisticas', 'Estatísticas', 'chart-pie', 'statistics'],
  ['perfil', 'Minha Sala de Aula', 'chalkboard-user', 'preferences'],
  ['versoes', 'Estatísticas para Nerds', 'clock', 'versions'],
  ['transparencia', 'Transparência', 'shield-check', null],
  ['assistente', 'Assistente IA', 'messages-square', 'agent'],
];
let version = 0,
  speechId = null;
const routeTrail = [location.hash || '#/direitos'];
function theme(value) {
  value = applyTheme(value);
  const b = document.querySelector('#theme-toggle');
  b.setAttribute('aria-label', value === 'dark' ? 'Ativar modo claro' : 'Ativar modo escuro');
  b.innerHTML = icon(value === 'dark' ? 'sun' : 'moon');
  try {
    localStorage.setItem('voz-theme', value);
  } catch {}
  refreshIcons();
}
const initialTheme = resolvedTheme();
document.documentElement.dataset.theme = initialTheme;
document.querySelector('#theme-toggle').innerHTML = icon(initialTheme === 'dark' ? 'sun' : 'moon');
document
  .querySelector('#theme-toggle')
  .setAttribute('aria-label', initialTheme === 'dark' ? 'Ativar modo claro' : 'Ativar modo escuro');
const route = () => {
  const [requested = 'direitos', raw = ''] = location.hash.replace(/^#\/?/, '').split('/');
  const area = requested === 'inicio' ? 'direitos' : requested;
  let id = '';
  try {
    id = decodeURIComponent(raw);
  } catch {}
  return { area: area || 'direitos', id };
};
async function render({ direction = 1, resetScroll = false, scrollTarget } = {}) {
  const renderStarted = performance.now();
  const revision = ++version;
  const { area, id } = route();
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
        if (changed && revision === version) void render();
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
  renderMobileNavigation(menuItems, area);
  navigation.innerHTML = menuItems
    .map(
      ([k, label, ico]) =>
        `<a class="nav-link ${k === area ? 'active' : ''}" href="#/${k}" ${k === area ? 'aria-current="page"' : ''}>${icon(ico)}${label}</a>`,
    )
    .join('');
  document.querySelector('[data-action="search"]').hidden = !enabled('search');
  document.querySelector('#account-link').hidden = !enabled('members');
  document.querySelector('#theme-toggle').hidden = !enabled('theme');
  document.querySelector('.menu-control').hidden = !any;
  document.querySelector('[data-action="menu-toggle"]').hidden = !any || !enabled('navigation');
  if (!enabled('navigation')) {
    navigation.hidden = false;
    document.querySelector('[data-action="menu-toggle"]').setAttribute('aria-expanded', 'true');
  }
  if (!enabled('viewModes')) state.view = 'grid';
  document.querySelector('.footer').hidden = !any;
  document.querySelector('#environment-note').innerHTML =
    any && state.config.demo
      ? '<div class="demo-note"><span></span>Exemplos identificados nos cards · notícias automáticas mostram sua fonte original</div>'
      : '';
  const main = document.querySelector('#main');
  main.setAttribute('aria-busy', 'true');
  try {
    let output = '';
    const feature = nav.find((n) => n[0] === area)?.[3] || (area === 'busca' ? 'search' : null);
    if (!any) output = '';
    else if (feature && !enabled(feature) && !(area === 'perfil' && enabled('members')))
      output = empty('Área indisponível', 'Esta ferramenta está desativada no momento.');
    else
      switch (area) {
        case 'assistente':
          output = (await import('./modules/agent.js')).agentPage(id || 'guide');
          break;
        case 'busca':
          output = await globalSearch(id);
          break;
        case 'direitos':
          output = await catalog('content');
          break;
        case 'radar':
          output = await radar();
          break;
        case 'oportunidades':
          output = jobsPage();
          break;
        case 'concursos':
          output = await catalog('contests');
          break;
        case 'voz':
          output = await voice();
          break;
        case 'mapa':
          output = await (await import('./modules/knowledge.js')).mapPage(id);
          break;
        case 'academia':
          output = await (await import('./modules/academic.js')).academicPage(id);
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
          output = empty('Página não encontrada');
      }
    if (
      enabled('agent') &&
      enabled('ai') &&
      ['direitos', 'concursos', 'oportunidades', 'transparencia', 'detalhe'].includes(area)
    ) {
      const agentArea =
        area === 'concursos'
          ? 'contests'
          : area === 'oportunidades'
            ? 'jobs'
            : area === 'direitos' || area === 'detalhe'
              ? 'news'
              : 'guide';
      output = (await import('./modules/agent.js')).agentLink(agentArea) + output;
    }
    if (revision !== version) return;
    await leaveContent(main, direction);
    if (revision !== version) return;
    if (resetScroll) window.scrollTo({ top: 0, behavior: 'instant' });
    main.innerHTML =
      (any && area !== 'direitos' && !output.includes('data-action="back"')
        ? `<a href="#/direitos" class="button ghost small page-back" data-action="back">${icon('arrow-left')}Voltar</a>`
        : '') +
      (any && ['inicio', 'direitos', 'radar', 'concursos'].includes(area)
        ? greeting('Explore as informações e ajuste os filtros à sua região.')
        : '') +
      output;
    main
      .querySelectorAll('[data-action="geolocate"]')
      .forEach((b) => (b.hidden = !enabled('geolocation')));
    main
      .querySelectorAll('[data-action="citation"]')
      .forEach((b) => (b.hidden = !enabled('citations')));
    main.querySelectorAll('.view-controls').forEach((b) => (b.hidden = !enabled('viewModes')));
    main.dataset.view = state.view;
    hydrateSavedChats(main);
    if (area === 'mapa' && enabled('knowledge'))
      (await import('./modules/knowledge.js')).mountMap(main);
    if (enabled('academic') && ['perfil', 'alertas', 'academia'].includes(area))
      (await import('./modules/academic.js')).mountAcademic(main, render);
    if (area === 'assistente' && enabled('agent'))
      (await import('./modules/agent.js')).hydrateAgent(main);
    hydrateRadar(main);
    hydrateViews(area, id);
    arrangeCards();
    enhanceNavigation();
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
    document.title =
      (nav.find((n) => n[0] === area)?.[1] ||
        (area === 'termos' ? 'Termos e Condições' : 'Publicação')) + ' · Voz do Professor';
    refreshIcons();
  } catch (e) {
    if (revision === version)
      main.innerHTML =
        empty('Não foi possível abrir esta área', e.message) +
        `<button class="button" data-action="retry">Tentar novamente</button>`;
  } finally {
    if (revision === version) {
      main.removeAttribute('aria-busy');
      performance.clearMeasures('voz-route');
      performance.measure('voz-route', { start: renderStarted, end: performance.now() });
    }
  }
}
document.querySelector('.skip').addEventListener('click', (e) => {
  e.preventDefault();
  document.querySelector('#main').focus();
});
document.addEventListener('click', async (e) => {
  const el = e.target.closest('[data-action]');
  if (!el) return;
  e.preventDefault();
  const action = el.dataset.action;
  try {
    if (action === 'home') {
      state.catalogPage = 1;
      state.filters.content = {};
      document.querySelector('#dialog').close();
      routeTrail.splice(0, routeTrail.length, '#/direitos');
      if (location.hash === '#/direitos') await render({ resetScroll: true });
      else location.hash = '#/direitos';
      return;
    }
    if (
      ['favorite', 'save-chat', 'delete-chat', 'read-all', 'read-notification'].includes(action) &&
      !state.vaultReady
    ) {
      toast('Entre e desbloqueie seu cofre para salvar.');
      location.hash = '#/perfil';
      return;
    }
    if (await chatAction(action, el.dataset.id)) {
      if (action === 'delete-chat') await render();
      return;
    }
    if (action === 'view') {
      state.view = el.dataset.view === 'list' ? 'list' : 'grid';
      if (state.vaultReady) await savePrivate();
      await render();
      return;
    }
    if (action === 'menu-toggle') {
      await toggleMenu(document.querySelector('#navigation'), el);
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
      dialog(
        'Buscar na plataforma',
        `<form data-form="global-search" class="search-form"><label class="sr-only" for="site-search">Palavra-chave</label><div class="search-input-wrap">${icon('search')}<input id="site-search" name="q" type="search" placeholder="Notícias, direitos, oportunidades…" required autofocus maxlength="120" autocomplete="off"><button class="icon-button" aria-label="Pesquisar">${icon('arrow-right')}</button></div><p class="muted small-text">Pesquise no catálogo. Você também poderá consultar a IA na página de resultados.</p></form>`,
      );
      document.querySelector('#dialog').classList.add('search-dialog');
      return;
    }
    if (action === 'favorite') {
      if (!enabled('favorites')) return;
      const id = el.dataset.id;
      await toggleFavorite(id);
      document.querySelectorAll('[data-action="favorite"]').forEach((b) => {
        if (b.dataset.id !== id) return;
        const saved = state.favorites.has(id);
        b.setAttribute('aria-pressed', String(saved));
        b.setAttribute('aria-label', saved ? 'Remover dos favoritos' : 'Adicionar aos favoritos');
        b.innerHTML =
          icon(saved ? 'bookmark-check' : 'bookmark') +
          (b.classList.contains('icon-button') ? '' : saved ? 'Salvo' : 'Salvar');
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
    if (action === 'read-all' || action === 'read-notification') {
      state.readAlerts = [
        ...new Set([
          ...state.readAlerts,
          ...(action === 'read-all'
            ? (state.currentAlerts || []).map((a) => a.alertKey)
            : [el.dataset.id]),
        ]),
      ];
      await savePrivate();
      await render();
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
    if (action === 'audio') {
      if (!enabled('audio')) return;
      if (!window.speechSynthesis) throw new Error('Leitura em voz alta indisponível.');
      speechSynthesis.cancel();
      if (speechId === el.dataset.id) {
        speechId = null;
        el.innerHTML = icon('play') + 'Ouvir';
        refreshIcons();
        return;
      }
      const r = state.records.get(el.dataset.id);
      const u = new SpeechSynthesisUtterance(
        [r.title, r.body, r.summary].filter(Boolean).join('. '),
      );
      u.lang = 'pt-BR';
      const v = speechSynthesis.getVoices().find((v) => v.localService && v.lang.startsWith('pt'));
      if (v) u.voice = v;
      speechId = r.id;
      u.onend = u.onerror = () => {
        speechId = null;
        el.innerHTML = icon('play') + 'Ouvir';
        refreshIcons();
      };
      el.innerHTML = icon('square') + 'Parar';
      speechSynthesis.speak(u);
      refreshIcons();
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
    if (action === 'new-story' || action === 'new-suggestion') {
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
      try {
        if (type === 'member-story') {
          await (await import('./modules/member-submissions.js')).submitStory(form);
          toast('Relato recebido para moderação.');
        } else await (await import('./modules/member-profile.js')).submitMember(type, form);
        await render();
      } finally {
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
      document.querySelector('#dialog').close();
      const dest = '#/busca/' + encodeURIComponent(v.q.trim());
      if (location.hash === dest) await render();
      else location.hash = dest;
    } else if (await submitProfile(type, form, v)) {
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
window.addEventListener('hashchange', () => {
  state.catalogPage = 1;
  const current = location.hash || '#/direitos';
  const backwards = routeTrail.at(-2) === current;
  if (backwards) routeTrail.pop();
  else if (routeTrail.at(-1) !== current) routeTrail.push(current);
  if (routeTrail.length > 60) routeTrail.shift();
  document.querySelector('#dialog').close();
  void render({ direction: backwards ? -1 : 1, resetScroll: true });
});
window.addEventListener('pagehide', () => window.speechSynthesis?.cancel());
window.addEventListener('storage', (e) => {
  if (e.key === 'voz-local-v2') location.reload();
});
installTermsGate();
collectTraffic();
installPhotoEditor();
installMotion();
void render().catch((e) => {
  document.querySelector('#main').innerHTML = empty('Servidor indisponível', e.message);
});
