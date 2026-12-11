import { api, state } from '../api.js';
import { h } from '../ui.js';
import { normalize } from '../../shared/filter.js';
import './school-map.css';

let municipalities;
export const regionMatches = (rows, value) => {
  const term = normalize(value)
    .replace(/[^\p{L}\p{N} ]/gu, ' ')
    .trim();
  if (term.length < 2) return [];
  return rows.filter(([city, uf]) => normalize(`${city} ${uf}`).includes(term)).slice(0, 12);
};
export const schoolMapShell = () => `<section class="card school-map-card" data-cs-ignore>
  <h2>Explore por região</h2><label for="school-region-search">Pesquisar cidade ou UF</label>
  <input id="school-region-search" type="search" placeholder="Ex.: Franca, Campinas ou SP" autocomplete="off" maxlength="100" aria-controls="school-region-options" aria-describedby="school-map-note">
  <div id="school-region-options" class="school-region-options" aria-label="Regiões encontradas"></div>
  <div id="school-map" class="school-map" aria-label="Mapa das regiões com estabelecimentos de educação"><p>Carregando mapa…</p></div>
  <p id="school-map-note" class="muted">Os círculos representam municípios, não a posição exata das escolas. Toque em um município para consultar os contatos. Mapa: OpenStreetMap; totais: base cadastral do Radar.</p>
  <p class="small-text">O mapa carrega imagens do OpenStreetMap, que recebe seu IP e a área visualizada. Sua localização precisa permanece no aparelho. <a href="https://www.openstreetmap.org/fixthemap" target="_blank" rel="noopener">Informar erro no mapa</a></p>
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
        scrollWheelZoom: false,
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
      if (input.value.trim().length >= 2 && !matches.length)
        options.textContent = 'Nenhuma região encontrada. Tente cidade ou UF.';
    });
    input.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        options.querySelector('button')?.focus();
      }
      if (e.key === 'Escape') {
        options.replaceChildren();
        input.value = '';
      }
    });
    let points = [];
    if (region.state && region.scope !== 'country') {
      const totals = await api('/schools/cities?state=' + encodeURIComponent(region.state));
      if (!container.isConnected) return;
      const byName = new Map(totals.map((r) => [normalize(r.city), r.total]));
      points = rows
        .filter(
          ([city, uf]) =>
            uf === region.state &&
            (region.scope !== 'city' || normalize(city) === normalize(region.city)),
        )
        .map(([city, uf, lat, lng]) => ({
          city,
          uf,
          lat,
          lng,
          total: byName.get(normalize(city)) || 0,
        }));
    } else {
      points = metadata.states.map(({ state: uf, total }) => {
        const places = rows.filter((r) => r[1] === uf);
        return {
          uf,
          city: '',
          total,
          lat: places.reduce((a, r) => a + r[2], 0) / places.length,
          lng: places.reduce((a, r) => a + r[3], 0) / places.length,
        };
      });
    }
    const bounds = [];
    for (const point of points) {
      if (!Number.isFinite(point.lat) || !Number.isFinite(point.lng)) continue;
      bounds.push([point.lat, point.lng]);
      const label = point.city ? `${point.city} / ${point.uf}` : point.uf;
      const popup = document.createElement('div');
      popup.innerHTML = `<strong>${h(label)}</strong><p>${point.total.toLocaleString('pt-BR')} estabelecimentos na base</p>`;
      const button = document.createElement('button');
      button.textContent = point.city ? 'Ver contatos' : 'Buscar neste estado';
      button.type = 'button';
      button.addEventListener('click', () => {
        if (point.city) choose(point.city, point.uf);
        else {
          form.elements.scope.value = 'state';
          form.elements.state.disabled = false;
          form.elements.state.value = point.uf;
          form.elements.city.required = false;
          form.requestSubmit();
        }
      });
      popup.append(button);
      L.circleMarker([point.lat, point.lng], {
        radius: Math.max(5, Math.min(17, 4 + Math.log10(point.total + 1) * 3)),
        color: '#a92840',
        fillColor: '#d9687d',
        fillOpacity: 0.75,
        weight: 2,
      })
        .bindTooltip(label)
        .bindPopup(popup)
        .addTo(map);
    }
    if (bounds.length === 1) map.setView(bounds[0], 12);
    else if (bounds.length) map.fitBounds(bounds, { padding: [24, 24], maxZoom: 12 });
    else map.setView([-14.2, -51.9], 4);
    const resize = new ResizeObserver(() => map.invalidateSize({ pan: false }));
    resize.observe(container);
    map.on('unload', () => resize.disconnect());
  } catch {
    if (container.isConnected)
      container.innerHTML =
        '<p>Mapa indisponível. Os filtros e a lista de contatos continuam disponíveis.</p>';
  }
}
