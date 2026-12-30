import { schoolName, pointGroups } from './school-format.js';
import { api, state } from '../api.js';
import { schoolPopupHTML } from './school-map-popup.js';
import { normalize } from '../../shared/filter.js';
import './school-map.css';
import './atlas.css';

let municipalities;
export const regionMatches = (rows, value) => {
  const term = normalize(value)
    .replace(/[^\p{L}\p{N} ]/gu, ' ')
    .trim();
  if (term.length < 2) return [];
  return rows.filter(([city, uf]) => normalize(`${city} ${uf}`).includes(term)).slice(0, 12);
};
export function mapCoverage({total,geocoding} = {}) {
  const located = geocoding?.located;
  if (!Number.isSafeInteger(total) || total < 0) return '';
  const national = `A base nacional reúne ${total.toLocaleString('pt-BR')} estabelecimentos.`;
  if (!Number.isSafeInteger(located) || located < 0 || located > total || !total) return national;
  const percent = (located / total).toLocaleString('pt-BR', {style:'percent', maximumFractionDigits:1});
  return `${national} Há coordenadas para ${located.toLocaleString('pt-BR')} deles (${percent}).`;
}

export const schoolMapShell = (metadata) => `<section class="card school-map-card" data-cs-ignore>
  <div class="map-search"><h2>Onde você quer trabalhar?</h2><label for="school-region-search">Pesquisar cidade ou UF</label>
  <input id="school-region-search" type="search" placeholder="Ex.: Franca, Campinas ou SP" autocomplete="off" maxlength="100" aria-controls="school-region-options" aria-describedby="school-map-note">
  <div id="school-region-options" class="school-region-options" role="group" aria-label="Regiões encontradas"></div></div>
  <div class="school-map-stage">
  <div class="school-map-tools" role="group" aria-label="Controles do mapa">
    <button type="button" class="button small" data-school-zoom="in" aria-label="Aproximar mapa">+</button>
    <button type="button" class="button small" data-school-zoom="out" aria-label="Afastar mapa">−</button>
    <button type="button" class="button small" data-school-overview>Ver região</button>
    <button type="button" class="button small" data-school-expand aria-pressed="false">Ampliar mapa</button>
  </div>
  <p id="school-map-selection" class="school-map-selection" role="status" hidden></p>
  <div id="school-map" class="school-map" aria-label="Mapa dos endereços dos estabelecimentos de educação"><p>Carregando mapa…</p></div></div>
  <div class="map-caption">
    <p id="school-map-note">Os números agrupam estabelecimentos próximos. Toque para aproximar e ver os endereços.</p>
    <details class="map-about">
      <summary>Sobre os dados</summary>
      <p>${mapCoverage(metadata)} Os cadastros são da Receita Federal e incluem estabelecimentos ativos na base de origem com atividade principal de ensino. O cadastro não comprova o funcionamento atual da escola.</p>
      <p>As coordenadas vêm do IBGE, pelo Cadastro Nacional de Endereços para Fins Estatísticos (CNEFE) do Censo 2022. O mapa cruza município, logradouro e número e descarta coordenadas divergentes. Um ponto pode reunir várias escolas. Endereços sem correspondência continuam na lista.</p>
      <p id="school-map-status" role="status">Localizando escolas na área do mapa…</p>
      <p>O OpenStreetMap recebe seu IP e a área visualizada para carregar o mapa. Sua localização precisa permanece no aparelho. <a href="https://www.openstreetmap.org/fixthemap" target="_blank" rel="noopener noreferrer">Informar erro no mapa</a></p>
    </details>
  </div>
</section>`;

export async function mountSchoolMap(root, region, metadata) {
  const container = root.querySelector('#school-map'),
    form = root.querySelector('[data-form="radar"]');
  if (!container || !form) return;
  try {
    const [module, rows] = await Promise.all([
      import('leaflet'),
      (municipalities ||= fetch(`${import.meta.env.BASE_URL}data/municipios.json`)
        .then((r) => {
          if (!r.ok) throw Error('Base municipal indisponível.');
          return r.json();
        })
        .catch((e) => {
          municipalities = null;
          throw e;
        })),
      import('leaflet/dist/leaflet.css'),
    ]);
    if (!container.isConnected) return;
    container.replaceChildren();
    const L = module.default,
      map = L.map(container, {
        scrollWheelZoom: true,
        wheelPxPerZoomLevel: 100,
        zoomControl: false,
        zoomSnap: 0.5,
        zoomDelta: 0.5,
        touchZoom: true,
        preferCanvas: true,
        attributionControl: true,
      });
    state.map = map;
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 18,
      minZoom: 3,
      updateWhenIdle: true,
      keepBuffer: 1,
      referrerPolicy: 'strict-origin-when-cross-origin',
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    }).addTo(map);
    const choose = (city, uf) => {
      form.elements.scope.value = 'city';
      form.elements.state.value = uf;
      form.elements.city.value = city;
      form.elements.state.disabled = false;
      form.elements.city.disabled = false;
      form.requestSubmit();
    };
    const input = root.querySelector('#school-region-search'),
      options = root.querySelector('#school-region-options');
    input.addEventListener('input', () => {
      const matches = regionMatches(rows, input.value);
      options.replaceChildren(
        ...matches.map(([city, uf]) => {
          const button = document.createElement('button');
          button.type = 'button';
          button.className = 'button small';
          button.textContent = `${city} / ${uf}`;
          button.addEventListener('click', () => choose(city, uf));
          return button;
        }),
      );
      const uf = input.value.trim().toUpperCase();
      if (metadata.states.some((s) => s.state === uf)) {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'button small';
        button.textContent = `Todo o estado de ${uf}`;
        button.addEventListener('click', () => {
          form.elements.scope.value = 'state';
          form.elements.state.disabled = false;
          form.elements.state.value = uf;
          form.elements.city.required = false;
          form.requestSubmit();
        });
        options.prepend(button);
      }
      if (input.value.trim().length >= 2 && !options.childElementCount)
        options.textContent = 'Nenhuma região encontrada. Tente cidade ou UF.';
    });
    input.addEventListener('keydown', (e) => {
      if(e.key==='Enter'){e.preventDefault();options.querySelector('button')?.click()}
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        options.querySelector('button')?.focus();
      }
      if (e.key === 'Escape') {
        options.replaceChildren();
        input.value = '';
      }
    });
    const selectedRegion =
      region.state && region.scope !== 'country' && (region.scope !== 'city' || region.city)
        ? region
        : { scope: 'country' };
    const places = rows.filter(
      ([city, uf]) =>
        selectedRegion.scope === 'country' ||
        (uf === selectedRegion.state &&
          (selectedRegion.scope !== 'city' || normalize(city) === normalize(selectedRegion.city))),
    );
    if (selectedRegion.scope === 'city' && places.length) map.setView(places[0].slice(2, 4), 13);
    else if (selectedRegion.scope === 'state' && places.length)
      map.fitBounds(
        places.map((r) => r.slice(2, 4)),
        { padding: [24, 24], maxZoom: 12 },
      );
    else map.setView([-14.2, -51.9], 4);
    input.value=selectedRegion.scope==='country'?'':[selectedRegion.city,selectedRegion.state].filter(Boolean).join(' / ');
    input.addEventListener('focus',()=>input.select());
    input.closest('.map-search').addEventListener('focusout',e=>{if(!e.currentTarget.contains(e.relatedTarget))options.replaceChildren()});
    const overview = { center: map.getCenter(), zoom: map.getZoom() };
    const stage = root.querySelector('.school-map-stage');
    const selection = root.querySelector('#school-map-selection');
    const layer = L.layerGroup().addTo(map),
      selected = L.layerGroup().addTo(map);
    const status = root.querySelector('#school-map-status');
    const controller = new AbortController(),
      details = new Map(),
      markers = new Map();
    const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let request = 0,
      timer,
      live = true,
      focusTicket = 0,
      focusEnd;
    root.querySelectorAll('[data-school-zoom]').forEach((button) =>
      button.addEventListener(
        'click',
        () => {
          map.setZoom(map.getZoom() + (button.dataset.schoolZoom === 'in' ? 0.5 : -0.5), {
            animate: !reduced(),
          });
        },
        { signal: controller.signal },
      ),
    );
    root.querySelector('[data-school-overview]').addEventListener(
      'click',
      () => {
        focusTicket++;
        if (focusEnd) map.off('moveend', focusEnd);
        focusEnd = null;
        map.stop();
        map.closePopup();
        selected.clearLayers();
        selection.hidden = true;
        map.setView(overview.center, overview.zoom, { animate: !reduced() });
      },
      { signal: controller.signal },
    );
    root.querySelector('[data-school-expand]').addEventListener(
      'click',
      (e) => {
        const expanded = stage.classList.toggle('is-expanded');
        e.currentTarget.setAttribute('aria-pressed', String(expanded));
        e.currentTarget.textContent = expanded ? 'Reduzir mapa' : 'Ampliar mapa';
        map.invalidateSize({ pan: false });
      },
      { signal: controller.signal },
    );
    const detail = async (id) => {
      if (details.has(id)) return details.get(id);
      const item = await api('/schools/item/' + id);
      if (details.size >= 200) details.delete(details.keys().next().value);
      details.set(id, item);
      return item;
    };
    const popupSize = () => ({
      maxWidth: Math.max(100, Math.min(340, container.clientWidth - 48)),
    });
    const openGroup = async (marker, ids, index = 0) => {
      marker
        .bindPopup('<p>Carregando contato…</p>', {
          ...popupSize(),
          className: 'school-popup',
        })
        .openPopup();
      try {
        const item = await detail(ids[index]);
        if (!live || !marker.isPopupOpen()) return;
        const box = document.createElement('div');
        box.innerHTML = schoolPopupHTML({...item,name:schoolName(item.name)});
        if (ids.length > 1) {
          const controls = document.createElement('div');
          controls.className = 'school-map-sharing';
          for (const [label, next] of [
            ['Anterior', (index - 1 + ids.length) % ids.length],
            ['Próxima', (index + 1) % ids.length],
          ]) {
            const button = document.createElement('button');
            button.type = 'button';
            button.textContent = label;
            button.addEventListener('click', () => void openGroup(marker, ids, next));
            controls.append(button);
          }
          const count = document.createElement('p');
          count.className = 'school-map-count';
          count.textContent = `${index + 1} de ${ids.length} estabelecimentos neste endereço`;
          box.append(count, controls);
        }
        marker.setPopupContent(box);
      } catch {
        if (live)
          marker.setPopupContent(
            '<p>Não foi possível carregar o contato. Consulte a lista abaixo.</p>',
          );
      }
    };
    const makeMarker = (point, target = layer, ids = [point.id]) => {
      const marker = L.circleMarker([point.lat, point.lng], {
        radius: 6,
        color: '#fff',
        weight: 1.5,
        fillColor: '#c52c46',
        fillOpacity: 0.95,
      }).addTo(target);
      marker.bindTooltip(
        ids.length > 1 ? `${ids.length} estabelecimentos neste endereço` : 'Ver escola',
      );
      marker.on('click', () => void openGroup(marker, ids));
      return marker;
    };
    const load = async () => {
      const serial = ++request,
        bounds = map.getBounds();
      const q = new URLSearchParams({
        scope: selectedRegion.scope,
        ...(selectedRegion.scope !== 'country' ? { state: selectedRegion.state } : {}),
        ...(selectedRegion.scope === 'city' ? { city: selectedRegion.city } : {}),
        south: Math.max(-90, bounds.getSouth()),
        north: Math.min(90, bounds.getNorth()),
        west: Math.max(-180, bounds.getWest()),
        east: Math.min(180, bounds.getEast()),
      });
      try {
        const result = await api('/schools/map?' + q);
        if (!live || serial !== request) return;
        const groups = pointGroups(result.items,map.getZoom(),(p,z)=>map.project(p,z));
        for (const [key, marker] of markers) {
          if (!groups.has(key) && !marker.isPopupOpen()) {
            layer.removeLayer(marker);
            markers.delete(key);
          }
        }
        for (const [key, { point, ids, cluster }] of groups) {
          if (markers.has(key)) continue;
          if (!cluster) {
            markers.set(key, makeMarker(point, layer, ids));
            continue;
          }
          const center=[point.lat,point.lng];
          const marker = L.marker(center, {
            title: `Aproximar ${ids.length} estabelecimentos`,
            icon:L.divIcon({className:'schools-cluster',html:String(ids.length),iconSize:[44,44]})
          }).addTo(layer);
          marker.on('click',()=>map.setView(center,Math.min(15,map.getZoom()+2),{animate:!reduced()}));
          markers.set(key,marker);
        }
        const n = (v) => v.toLocaleString('pt-BR');
        status.textContent =
          `Nesta seleção, ${n(result.located)} de ${n(result.total)} estabelecimentos têm coordenadas. Escolas na área exibida: ${n(result.items.length)}.` +
          (result.limited ? ' Aproxime o mapa para ver os demais pontos desta área.' : '') +
          (result.total > result.located
            ? ' As demais continuam disponíveis na lista, ainda sem coordenadas verificadas.'
            : '');
      } catch {
        if (live && serial === request)
          status.textContent =
            'Pontos temporariamente indisponíveis. Os contatos continuam na lista.';
      }
    };
    const schedule = () => {
      clearTimeout(timer);
      timer = setTimeout(() => void load(), 180);
    };
    map.on('moveend', schedule);
    void load();
    root.addEventListener(
      'click',
      async (e) => {
        const button = e.target.closest('[data-school-map-id]');
        if (!button) return;
        const id = Number(button.dataset.schoolMapId);
        if (!Number.isSafeInteger(id)) return;
        const ticket = ++focusTicket;
        button.disabled = true;
        try {
          const item = await detail(id);
          if (!live || ticket !== focusTicket) return;
          if (!item.location) {
            status.textContent = 'Este endereço ainda não tem coordenada verificada.';
            return;
          }
          stage.scrollIntoView({ behavior: reduced() ? 'instant' : 'smooth', block: 'start' });
          if (focusEnd) map.off('moveend', focusEnd);
          focusEnd = null;
          map.stop();
          map.closePopup();
          selected.clearLayers();
          selection.textContent = 'Escola selecionada: ' + schoolName(item.name);
          selection.hidden = false;
          const point = L.latLng(item.location.lat, item.location.lng);
          L.marker(point, {
            interactive: false,
            keyboard: false,
            icon: L.divIcon({
              className: 'school-focus-pin',
              html: '<span aria-hidden="true"></span>',
              iconSize: [44, 44],
              iconAnchor: [22, 22],
            }),
          }).addTo(selected);
          const marker = makeMarker({ id, ...item.location }, selected);
          marker.setStyle({ radius: 10, color: '#fff', weight: 3, fillColor: '#ba1736' });
          const show = () => {
            focusEnd = null;
            if (live && ticket === focusTicket) void openGroup(marker, [id]);
          };
          if (reduced() || (map.getZoom() === 17 && map.getCenter().equals(point))) {
            map.setView(point, 17, { animate: false });
            show();
          } else {
            focusEnd = show;
            map.once('moveend', show);
            map.flyTo(point, 17, { duration: 0.75 });
          }
        } catch {
          if (live) status.textContent = 'Não foi possível abrir esse endereço. Tente novamente.';
        } finally {
          button.disabled = false;
        }
      },
      { signal: controller.signal },
    );
    map.on('unload', () => {
      live = false;
      focusTicket++;
      if (focusEnd) map.off('moveend', focusEnd);
      request++;
      clearTimeout(timer);
      controller.abort();
      details.clear();
    });
    let activePopup, fitFrame;
    const fitPopup = () => {
      cancelAnimationFrame(fitFrame);
      fitFrame = requestAnimationFrame(() => {
        if (!live || !activePopup?.isOpen()) return;
        const height = `${activePopup.getElement().offsetHeight + 48}px`;
        if (container.style.getPropertyValue('--school-popup-space') !== height) {
          container.style.setProperty('--school-popup-space', height);
          map.invalidateSize({ pan: false });
          activePopup.update();
        }
      });
    };
    const popupResize = new ResizeObserver(fitPopup);
    map.on('popupopen', ({ popup }) => {
      activePopup = popup;
      popupResize.disconnect();
      popupResize.observe(popup.getElement());
      fitPopup();
    });
    map.on('popupclose', ({ popup }) => {
      if (activePopup === popup) {
        activePopup = null;
        popupResize.disconnect();
        cancelAnimationFrame(fitFrame);
        container.style.removeProperty('--school-popup-space');
      }
    });
    const resize = new ResizeObserver(() => {
      map.invalidateSize({ pan: false });
      const size = popupSize();
      if (activePopup && activePopup.options.maxWidth !== size.maxWidth) {
        Object.assign(activePopup.options, size);
        activePopup.update();
      }
    });
    resize.observe(container);
    map.on('unload', () => {
      resize.disconnect();
      popupResize.disconnect();
      cancelAnimationFrame(fitFrame);
      container.style.removeProperty('--school-popup-space');
    });
  } catch {
    const note = root.querySelector('#school-map-status');
    if (note) note.textContent = 'Cobertura da seleção indisponível no momento.';
    if (container.isConnected)
      container.innerHTML =
        '<p>Mapa indisponível. Os filtros e a lista de contatos continuam disponíveis.</p>';
  }
}
