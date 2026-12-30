import { schoolName, otherCourse } from './school-format.js';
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

const UFS =
  'AC AL AP AM BA CE DF ES GO MA MT MS MG PA PB PR PE PI RJ RN RS RO RR SC SP SE TO'.split(' ');
const count = (n) => Number(n).toLocaleString('pt-BR');
const cities = new Map();
let mapMetadata;
import {observeTail,tail} from './continuation.js';

function preferences() {
  if (state.filters.school?.scope) return state.filters.school;
  return { scope: 'country', state: '', city: '', page: 1, submitted: true };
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
  return `<article class="card school-card" data-course="${otherCourse(item.name)}" data-record="school-${h(item.id)}"><h2>${h(schoolName(item.name))}</h2><dl><dt>${icon('phone')}Telefone</dt><dd>${phones}</dd><dt>${icon('mail')}E-mail</dt><dd>${email}</dd><dt>${icon('map-pin')}Endereço</dt><dd>${h(item.address || 'Não informado')}<div class="school-map-actions">${item.location ? `<button type="button" class="button small" data-school-map-id="${item.id}">${icon('map-pin')}Onde fica?</button>` : `<span class="small-text">Localização ainda indisponível neste mapa: endereço sem coordenada verificada.</span>`}</div></dd></dl></article>`;
}

function resultsHTML(result) {
  if (!result.total)
    return empty(
      'Nenhum estabelecimento nesta seleção',
      'Confira a cidade e a UF, ou amplie a busca para o estado. A cobertura depende do arquivo cadastral importado.',
    );
  const start = (result.page - 1) * result.pageSize + 1;
  return `<div class="school-result-heading">${enabled('viewModes') ? viewControls(state) : ''}</div><h2>Escolas e estabelecimentos de ensino</h2><p class="small-text muted">A separação é estimada pelo nome. Telefones e e-mails do cadastro da Receita podem estar desatualizados. Confirme antes de enviar documentos.</p><div class="masonry">${result.items.filter(i=>!otherCourse(i.name)).map(schoolCard).join('')}</div><section data-courses ${result.items.some(i=>otherCourse(i.name))?'':'hidden'}><h3>Cursos livres, academias e outros</h3><div class="masonry">${result.items.filter(i=>otherCourse(i.name)).map(schoolCard).join('')}</div></section><p class="catalog-count small-text muted" role="status">${count(result.total)} estabelecimentos · exibindo ${count(start)}–${count(start + result.items.length - 1)}</p>${tail(result.page,result.pages)}`;
}

export async function radar() {
  const region = preferences();
  const intro = '<h2>Radar de Escolas</h2>';
  let metadata;
  try {
    metadata = await api('/schools/metadata');
    mapMetadata = metadata;
  } catch (error) {
    return intro + empty('Base temporariamente indisponível', error.message) + '<button class="button" data-action="retry">Tentar de novo</button>';
  }
  let body = empty(
    'Escolha onde buscar',
    'Informe cidade e estado, use o CEP do seu endereço ou toque em Usar minha localização. Você também pode consultar um estado inteiro ou todo o Brasil.',
  );
  if (region.submitted) {
    try {
      body = resultsHTML(await api('/schools?' + queryFor(region)));
    } catch (error) {
      body = empty('Não foi possível consultar', error.message) + '<button class="button" data-action="retry">Tentar de novo</button>';
    }
  }
  return (
    intro +
    `<form class="filters school-filters" data-form="radar"><div hidden>${select(
      'scope',
      'Onde buscar',
      [
        ['city', 'Na cidade'],
        ['state', 'No estado'],
        ['country', 'Em todo o Brasil'],
      ],
      region.scope,
      false,
    )}${select('state', 'Estado', [['', 'Selecione o estado'], ...UFS], region.state, false)}${field('city', 'Cidade', region.city, 'text', 'list="school-cities" maxlength="100" autocomplete="address-level2" placeholder="Ex.: Franca"')}${field('postal', 'CEP do seu endereço (opcional)', '', 'text', 'inputmode="numeric" autocomplete="postal-code" maxlength="9" placeholder="Ex.: 14400-000"')}</div><datalist id="school-cities"></datalist><button type="button" hidden data-school-cep></button>${enabled('geolocation') ? ' <button type="button" class="button small" data-action="geolocate">Usar minha localização</button>' : ''} <button type="button" class="button small" data-country>Brasil inteiro</button> <a href="#/transparencia">Fontes e cobertura</a></form>${schoolMapShell(metadata)}<section id="school-results" aria-label="Resultados de escolas" aria-live="polite">${body}</section>`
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


export function hydrateRadar(root) {
  const form = root.querySelector('form[data-form="radar"]');
  if (!form) return;
  const active=preferences();
  observeTail(root.querySelector('#school-results'),async page=>{
    const r=await api('/schools?'+queryFor({...active,page}));
    return {html:r.items.map(schoolCard).join(''),total:r.total,pages:r.pages,onAdd(nodes){
      const courses=root.querySelector('[data-courses]');
      for(const node of nodes)if(node.dataset.course==='true'){
        courses.hidden=false;
        courses.querySelector('.masonry').append(node);
      }
      root.querySelector('#school-results .catalog-count').textContent=count(root.querySelectorAll('#school-results .school-card').length)+' de '+count(r.total)+' estabelecimentos';
      arrangeCards();
    }};
  });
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
