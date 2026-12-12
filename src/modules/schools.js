import { schoolMapShell, mountSchoolMap } from './school-map.js';
import { api, state, locationFilters, enabled } from '../api.js';
import {
  h,
  icon,
  heading,
  field,
  select,
  empty,
  viewControls,
  arrangeCards,
  refreshIcons,
  toast,
} from '../ui.js';

const KEY = 'voz-school-region';
const UFS =
  'AC AL AP AM BA CE DF ES GO MA MT MS MG PA PB PR PE PI RJ RN RS RO RR SC SP SE TO'.split(' ');
const count = (n) => Number(n).toLocaleString('pt-BR');
const cities = new Map();
let mapMetadata;

function preferences() {
  if (state.filters.school?.scope) return state.filters.school;
  let saved;
  try {
    saved = JSON.parse(localStorage.getItem(KEY));
  } catch {}
  if (
    saved &&
    ['city', 'state', 'country'].includes(saved.scope) &&
    (!saved.state || UFS.includes(saved.state))
  ) {
    return (state.filters.school = {
      scope: saved.scope,
      state: saved.state || '',
      city: String(saved.city || '').slice(0, 100),
      page: 1,
      submitted: true,
    });
  }
  const region = locationFilters('school');
  return {
    scope: 'city',
    state: region.state || '',
    city: region.city || '',
    page: 1,
    submitted: !!(region.state && region.city),
  };
}

const queryFor = (value) =>
  new URLSearchParams({
    scope: value.scope,
    page: String(value.page || 1),
    ...(value.scope !== 'country' ? { state: value.state } : {}),
    ...(value.scope === 'city' ? { city: value.city } : {}),
  });

function schoolCard(item) {
  const phones =
    item.phones
      .map((phone) => {
        const digits = phone.replace(/\D/g, '');
        return digits.length >= 8 && digits.length <= 13
          ? `<a href="tel:${h(digits)}">${h(phone)}</a>`
          : h(phone);
      })
      .join('<br>') || 'Não informado';
  const email = /^[^\s<>@]+@[^\s<>@]+\.[^\s<>@]+$/.test(item.email)
    ? `<a href="mailto:${h(encodeURIComponent(item.email))}">${h(item.email)}</a>`
    : h(item.email || 'Não informado');
  return `<article class="card school-card"><h2>${h(item.name)}</h2><dl><dt>${icon('phone')}Telefone</dt><dd>${phones}</dd><dt>${icon('mail')}E-mail</dt><dd>${email}</dd><dt>${icon('map-pin')}Endereço</dt><dd>${h(item.address || 'Não informado')}<div class="school-map-actions">${item.location ? `<button type="button" class="button small" data-school-map-id="${item.id}">${icon('map-pin')}Onde fica?</button>` : `<span class="small-text">Endereço ainda sem coordenada verificada.</span><a href="https://www.openstreetmap.org/search?query=${h(encodeURIComponent(item.address))}" target="_blank" rel="noopener noreferrer">Pesquisar endereço no OpenStreetMap</a>`}</div></dd></dl></article>`;
}

function resultsHTML(result) {
  if (!result.total)
    return empty(
      'Nenhum estabelecimento nesta seleção',
      'Confira a cidade e a UF, ou amplie a busca para o estado. A cobertura depende do arquivo cadastral importado.',
    );
  const start = (result.page - 1) * result.pageSize + 1;
  return `<div class="school-result-heading"><p role="status">${count(result.total)} estabelecimentos · exibindo ${count(start)}–${count(start + result.items.length - 1)}</p>${enabled('viewModes') ? viewControls(state) : ''}</div><div class="masonry">${result.items.map(schoolCard).join('')}</div><div class="school-pagination" aria-label="Páginas de escolas"><button type="button" class="button small" data-school-page="${result.page - 1}" ${result.page <= 1 ? 'disabled' : ''}>${icon('chevron-left')}Anterior</button><span>Página ${count(result.page)} de ${count(result.pages)}</span><button type="button" class="button small" data-school-page="${result.page + 1}" ${result.page >= result.pages ? 'disabled' : ''}>Próxima${icon('chevron-right')}</button></div><form data-school-jump class="school-page-jump"><label>Ir à página <input name="page" type="number" min="1" max="${result.pages}" value="${result.page}" required aria-label="Número da página"></label><button class="button small">Ir</button></form>`;
}

export async function radar() {
  const region = preferences();
  const intro = heading(
    'Conexões no território',
    'Radar de Escolas',
    'Encontre contatos de escolas, cursos e outros estabelecimentos de educação.',
  );
  let metadata;
  try {
    metadata = await api('/schools/metadata');
    mapMetadata = metadata;
  } catch (error) {
    return intro + empty('Base temporariamente indisponível', error.message);
  }
  let body = empty(
    'Escolha onde buscar',
    'Informe cidade e estado, use o CEP do seu endereço ou toque em Usar minha localização. Você também pode consultar um estado inteiro ou todo o Brasil.',
  );
  if (region.submitted) {
    try {
      body = resultsHTML(await api('/schools?' + queryFor(region)));
    } catch (error) {
      body = empty('Não foi possível consultar', error.message);
    }
  }
  return (
    intro +
    `<form class="filters school-filters" data-form="radar"><div class="form-grid">${select(
      'scope',
      'Onde buscar',
      [
        ['city', 'Na cidade'],
        ['state', 'No estado'],
        ['country', 'Em todo o Brasil'],
      ],
      region.scope,
      false,
    )}${select('state', 'Estado', [['', 'Selecione o estado'], ...UFS], region.state, false)}${field('city', 'Cidade', region.city, 'text', 'list="school-cities" maxlength="100" autocomplete="address-level2" placeholder="Ex.: Franca"')}${field('postal', 'CEP do seu endereço (opcional)', '', 'text', 'inputmode="numeric" autocomplete="postal-code" maxlength="9" placeholder="Ex.: 14400-000"')}</div><datalist id="school-cities"></datalist><div class="form-actions"><button class="button primary">${icon('search')}Buscar estabelecimentos</button>${enabled('geolocation') ? `<button type="button" class="button" data-action="geolocate">${icon('locate-fixed')}Usar minha localização</button>` : ''}<button type="button" class="button ghost" data-school-cep>Preencher pelo CEP</button></div><p class="filter-note">Para listar toda a cidade, não precisamos do número da sua residência. GPS é processado no aparelho; somente cidade e UF são consultadas no servidor. Ao preencher pelo CEP, esse código é consultado no ViaCEP. Você pode corrigir a cidade sugerida.</p></form><p class="school-source">Fonte: dados públicos do CNPJ / Receita Federal, arquivo fornecido pelo responsável. Base importada em ${h(new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo' }).format(new Date(metadata.importedAt)))}, com ${count(metadata.total)} estabelecimentos no Brasil. Somente situação ativa (02) nos arquivos de origem. Nome fantasia prioritário, sem usar nome civil de empresário individual como substituto. Inclui outras atividades de ensino; cadastro e contatos não garantem funcionamento atual. <a href="#/transparencia">Fontes, limites e correção de dados</a>.</p>${schoolMapShell()}<section id="school-results" aria-label="Resultados de escolas" aria-live="polite">${body}</section>`
  );
}

export function submitSchoolSearch(form) {
  const v = Object.fromEntries(new FormData(form));
  if (v.scope !== 'country' && !UFS.includes(v.state)) throw new Error('Selecione o estado.');
  if (v.scope === 'city' && !v.city?.trim()) throw new Error('Informe a cidade.');
  const region = {
    scope: v.scope,
    state: v.scope === 'country' ? '' : v.state,
    city: v.scope === 'city' ? v.city.trim() : '',
    page: 1,
    submitted: true,
  };
  state.filters.school = region;
  try {
    localStorage.setItem(
      KEY,
      JSON.stringify({ scope: region.scope, state: region.state, city: region.city }),
    );
  } catch {}
}

async function fillCities(form) {
  const uf = form.elements.state.value;
  const list = form.querySelector('#school-cities');
  if (!uf) {
    list.innerHTML = '';
    return;
  }
  try {
    if (!cities.has(uf))
      cities.set(uf, await api('/schools/cities?state=' + encodeURIComponent(uf)));
    if (form.isConnected && form.elements.state.value === uf)
      list.innerHTML = cities
        .get(uf)
        .map(({ city }) => `<option value="${h(city)}"></option>`)
        .join('');
  } catch (error) {
    toast(error.message);
  }
}

function fieldState(form) {
  const scope = form.elements.scope.value;
  form.elements.state.disabled = scope === 'country';
  form.elements.state.required = scope !== 'country';
  form.elements.city.disabled = scope !== 'city';
  form.elements.city.required = scope === 'city';
}

export async function schoolRegionSelected(form) {
  form.elements.scope.value = 'city';
  fieldState(form);
  await fillCities(form);
  submitSchoolSearch(form);
}

let requestId = 0;
async function changePage(page) {
  const container = document.querySelector('#school-results');
  if (!container || !Number.isInteger(page) || page < 1) return;
  const request = ++requestId;
  container.setAttribute('aria-busy', 'true');
  try {
    const region = { ...preferences(), page };
    const result = await api('/schools?' + queryFor(region));
    if (request !== requestId || !container.isConnected) return;
    state.filters.school = { ...region, page: result.page };
    container.innerHTML = resultsHTML(result);
    arrangeCards();
    refreshIcons();
    container.scrollIntoView({
      block: 'start',
      behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
    });
  } catch (error) {
    toast(error.message);
  } finally {
    if (request === requestId) container.removeAttribute('aria-busy');
  }
}

export function hydrateRadar(root) {
  const form = root.querySelector('form[data-form="radar"]');
  if (!form) return;
  fieldState(form);
  void fillCities(form);
  void mountSchoolMap(root, preferences(), mapMetadata);
  form.addEventListener('change', (event) => {
    if (event.target.name === 'scope') fieldState(form);
    if (event.target.name === 'state') {
      form.elements.city.value = '';
      void fillCities(form);
    }
  });
  form.querySelector('[data-school-cep]').addEventListener('click', async (event) => {
    const button = event.currentTarget,
      postal = form.elements.postal.value.replace(/\D/g, '');
    if (!/^\d{8}$/.test(postal)) return toast('Informe um CEP com oito dígitos.');
    button.disabled = true;
    try {
      const region = await api('/schools/cep/' + postal);
      if (!form.isConnected) return;
      form.elements.scope.value = 'city';
      fieldState(form);
      form.elements.state.value = region.state;
      form.elements.city.value = region.city;
      await fillCities(form);
      toast(
        `Cidade preenchida: ${region.city} / ${region.state}. Toque em Buscar estabelecimentos.`,
      );
    } catch (error) {
      toast(error.message);
    } finally {
      button.disabled = false;
    }
  });
}

document.addEventListener('click', (event) => {
  const button = event.target.closest('[data-school-page]');
  if (button && !button.disabled) void changePage(Number(button.dataset.schoolPage));
});
document.addEventListener('submit', (event) => {
  if (!event.target.matches('form[data-school-jump]')) return;
  event.preventDefault();
  void changePage(Number(event.target.elements.page.value));
});
window.addEventListener('voz-local-cleared', () => {
  try {
    localStorage.removeItem(KEY);
  } catch {}
});
