import { api, enabled } from '../api.js';
import { h, heading, field, select, empty, toast } from '../ui.js';
import { categories } from '../../shared/academic.js';
import './knowledge.css';
const labels = [
  ['all', 'Todas as relações'],
  ['citation', 'Citações verificadas'],
  ['source', 'Fonte em comum'],
  ['topic', 'Palavra-chave'],
  ['author', 'Autoria coincidente'],
  ['period', 'Período'],
  ['concept', 'Afinidade sugerida'],
  ['area', 'Área'],
];
const paint = (area) =>
  [
    '#ff9688',
    '#9cb5ff',
    '#e5b561',
    '#55ccbd',
    '#cbacf5',
    '#9cc877',
    '#7cb6df',
    '#ffb97d',
    '#f586a9',
    '#cad0da',
  ][categories.indexOf(area)] || '#cad0da';
let initial = null;
export async function mapPage(id) {
  if (!enabled('academic')) return empty('O hub está desativado.');
  initial = id || (await api('/academic')).items[0]?.id;
  if (!initial)
    return empty(
      'Ainda não há fichas publicadas.',
      'O mapa será formado pelas primeiras publicações aprovadas.',
    );
  return (
    heading(
      'Pesquisa e memória',
      'Mapa do conhecimento',
      'Explore as relações de cada ficha. As linhas contínuas indicam citações conferidas. As tracejadas mostram afinidades, sem comprovar influência.',
    ) +
    `
 <section class="network" data-network data-cs="skip">
 <form data-find class="network-find">${field('q', 'Título, autoria ou palavra-chave', '', 'search', 'maxlength="200"')}<button class="button">Buscar</button>${select('type', 'Conexões', labels, 'all', false)}</form>
 <div data-hits></div><div data-route aria-live="polite"></div><div class="network-layout">
 <div class="network-sky"><svg viewBox="0 0 600 490" width="600" height="490" role="group" aria-label="Rede interativa. Selecione um nó para ver a ficha." data-graph></svg>
 <div class="network-zoom"><button aria-label="Aproximar" data-zoom="1.3">+</button><button aria-label="Afastar" data-zoom=".77">−</button><button data-zoom="0">Centralizar</button></div></div>
 <aside class="card" data-selection aria-live="polite"></aside></div>
 <div data-trail class="form-actions"></div><div data-index></div>
 <p class="muted">A cor representa a área do conhecimento. A afinidade usa conceitos do título, resumo e palavras-chave. Pesquise uma segunda ficha para traçar um caminho. Nomes coincidentes podem ser de pessoas diferentes.</p></section>`
  );
}
export function mountMap(main) {
  const root = main.querySelector('[data-network]');
  if (!root) return;
  const el = (s) => root.querySelector(s),
    svg = el('[data-graph]'),
    form = el('[data-find]');
  let current = initial,
    page = 1,
    scale = 1,
    x = 0,
    y = 0,
    selected = 0,
    model = null,
    epoch = 0,
    trail = [],
    drag = null,
    moved = false;
  const move = () =>
    svg
      .querySelector('[data-world]')
      ?.setAttribute('transform', `translate(${300 + x} ${235 + y}) scale(${scale})`);
  const zoom = (n) => {
    if (!n) {
      scale = 1;
      x = y = 0;
    } else scale = Math.min(3.5, Math.max(0.52, scale * n));
    move();
  };
  function choose(i) {
    const item = model.nodes[i];
    if (!item) return;
    selected = i;
    for (const n of svg.querySelectorAll('[data-n]'))
      n.classList.toggle('picked', Number(n.dataset.n) === i);
    for (const line of svg.querySelectorAll('[data-edge]'))
      line.classList.toggle('picked', Number(line.dataset.edge) === i);
    const reasons = model.edges[i - 1]?.reasons || [];
    el('[data-selection]').innerHTML =
      `<p class="meta">${h(item.area)} · ${h(item.kind)}</p><h2>${h(item.title)}</h2><p>${h(item.summary)}</p>
 ${i ? `<h3>Por que se conectam?</h3><ul>${reasons.map((r) => `<li>${h(r.label)}${r.detail ? ' · ' + h(r.detail) : ''}</li>`).join('')}</ul><button class="button primary" data-expand>Expandir este nó</button>` : ''}
 <a class="button" href="#/academia/${item.id}">Abrir ficha</a>
 ${item.kind !== 'Perfil acadêmico' && model.nodes[0].kind !== 'Perfil acadêmico' && enabled('agent') && enabled('ai') ? `<a class="button" href="#/assistente/research-${current}${i ? '_' + item.id : ''}">Perguntar à IA</a>` : ''}`;
  }
  function draw() {
    const nodes = model.nodes,
      count = nodes.length - 1;
    const points = nodes.map((n, i) => {
      const a =
        (2 * Math.PI * (i - 1)) / Math.max(count, 1) - Math.PI / 2 + (count === 2 ? 0.78 : 0.4);
      return i ? [Math.cos(a) * (count < 6 ? 166 : 200), Math.sin(a) * 166] : [0, 0];
    });
    svg.innerHTML = `<g data-world><circle fill="none" stroke="#324151" r="166"/><circle fill="none" stroke="#2a3543" r="217"/>${model.edges.map((e, j) => `<line data-edge="${j + 1}" class="${e.reasons.some((r) => ['citation', 'citedBy'].includes(r.type)) ? 'verified' : ''}" x1="0" y1="0" x2="${points[j + 1][0]}" y2="${points[j + 1][1]}"/>`).join('')}${nodes.map((n, i) => `<g data-n="${i}" role="button" tabindex="0" aria-label="${i ? i+' · ' : ''}${h(n.title)}" transform="translate(${points[i].join(' ')})"><circle opacity=".12" fill="${paint(n.area)}" r="${i ? 43 : 55}"/><circle r="${i ? 27 : 36}" fill="${paint(n.area)}"/><text y="6">${i || '●'}</text><title>${h(n.title)}</title>${count <= 5 ? `<text class="node-title" y="${i ? 48 : 62}">${h(n.title.length > 20 ? n.title.slice(0, 18) + '…' : n.title)}</text>` : ''}</g>`).join('')}</g>`;
    zoom(0);
    choose(0);
    el('[data-index]').innerHTML =
      `<h2>Relações desta ficha</h2>${count ? model.edges.map((e, j) => `<button class="network-item" data-pick="${j + 1}"><b>${j + 1} · ${h(nodes[j + 1].title)}</b><span>${h(e.reasons.map((r) => r.label).join(' · '))}</span></button>`).join('') : '<p>Nenhuma relação encontrada neste filtro.</p>'}
 <div class="form-actions"><button class="button" data-page="-1" ${page <= 1 ? 'disabled' : ''}>Anterior</button>Página ${page}<button class="button" data-page="1" ${!model.more ? 'disabled' : ''}>Próxima</button></div>`;
    el('[data-trail]').innerHTML = trail.length
      ? 'Caminho percorrido ' +
        trail
          .map((t, i) => `<button class="button small" data-trail="${i}">${h(t.title)} →</button>`)
          .join('') +
        h(nodes[0].title)
      : '';
  }
  async function load(key, num = 1) {
    const version = ++epoch;
    el('[data-route]').replaceChildren();
    try {
      const next = await api(
        '/academic/' +
          encodeURIComponent(key) +
          '/graph?' +
          new URLSearchParams({ type: form.elements.type.value, page: num }),
      );
      if (!root.isConnected || version !== epoch) return;
      model = next;
      current = key;
      page = num;
      draw();
    } catch (e) {
      if (version === epoch) {
        svg.replaceChildren();
        el('[data-selection]').textContent = 'Ficha indisponível. Pesquise outro trabalho.';
        el('[data-index]').replaceChildren();
        model = null;
      }
    }
  }
  form.onsubmit = async (e) => {
    e.preventDefault();
    try {
      const result = await api('/academic?' + new URLSearchParams({ q: form.elements.q.value }));
      el('[data-hits]').innerHTML =
        result.items
          .map(
            (r) =>
              `<button class="button small" data-search-id="${r.id}">${h(r.title)}</button> ${current !== r.id ? `<button class="button small" data-target-id="${r.id}" aria-label="Traçar caminho até ${h(r.title)}">Traçar caminho</button>` : ''}`,
          )
          .join('') || 'Nenhuma ficha encontrada.';
    } catch (err) {
      toast(err.message);
    }
  };
  form.elements.type.onchange = () => load(current);
  svg.onpointerdown = (e) => {
    drag = [e.clientX, e.clientY, x, y];
    moved = false;
  };
  svg.onpointermove = (e) => {
    if (!drag) return;
    const dx = e.clientX - drag[0],
      dy = e.clientY - drag[1],
      k = 600 / svg.getBoundingClientRect().width;
    if (Math.abs(dx) + Math.abs(dy) > 6) {
      moved = true;
      svg.setPointerCapture(e.pointerId);
      x = drag[2] + dx * k;
      y = drag[3] + dy * k;
      move();
    }
  };
  svg.onpointerup = svg.onpointercancel = () => {
    drag = null;
  };
  svg.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      zoom(e.deltaY > 0 ? 0.9 : 1.11);
    },
    { passive: false },
  );
  svg.onkeydown = (e) => {
    if (e.target.dataset.n && ['Enter', ' '].includes(e.key)) {
      e.preventDefault();
      choose(Number(e.target.dataset.n));
    }
  };
  root.onclick = (e) => {
    const n = e.target.closest('[data-n]');
    if (n && !moved) choose(Number(n.dataset.n));
    const b = e.target.closest('button');
    if (!b) return;
    const d = b.dataset;
    if (d.zoom) zoom(Number(d.zoom));
    if (d.pick) {
      choose(Number(d.pick));
      el('[data-selection]').scrollIntoView({ block: 'nearest' });
    }
    if (d.targetId) {
      const box = el('[data-route]'),
        start = current;
      box.textContent = 'Buscando conexões…';
      api(
        '/academic/' +
          encodeURIComponent(start) +
          '/path/' +
          encodeURIComponent(d.targetId) +
          '?type=' +
          encodeURIComponent(form.elements.type.value),
      )
        .then(({ steps, capped }) => {
          if (start !== current) return;
          box.innerHTML = steps.length
            ? `<article class="card"><h2>Caminho entre as fichas</h2><ol>${steps.map((n) => `<li>${n.reason ? h(n.reason) + ' → ' : ''}<button class="button small" data-search-id="${h(n.id)}">${h(n.title)}</button></li>`).join('')}</ol><small>Afinidade não comprova citação. ${capped ? 'Percurso limitado aos primeiros 500 nós.' : ''}</small></article>`
            : capped
              ? 'Busca limitada a 500 nós. Refine as conexões.'
              : 'Nenhum caminho neste filtro.';
        })
        .catch(() => (box.textContent = 'Não foi possível traçar o caminho.'));
    }
    if (d.searchId) {
      trail = [];
      el('[data-hits]').replaceChildren();
      void load(d.searchId);
    }
    if (d.page) {
      void load(current, page + Number(d.page));
      svg.scrollIntoView({ block: 'center' });
    }
    if (d.trail) {
      const t = trail[Number(d.trail)];
      trail = trail.slice(0, Number(d.trail));
      void load(t.id);
    }
    if (d.expand !== undefined && model) {
      trail.push(model.nodes[0]);
      trail = trail.slice(-12);
      void load(model.nodes[selected].id);
    }
  };
  void load(current);
}
