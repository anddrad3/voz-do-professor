import { h, icon, refreshIcons } from '../ui.js';
import { orderedNavigation, moveNavigation } from '../../shared/navigation-order.js';
const defaults = ['direitos', 'oportunidades', 'concursos', 'voz'];
const labels = {
  direitos: 'Notícias',
  oportunidades: 'Vagas',
  concursos: 'Concursos',
  voz: 'Relatos',
  radar: 'Escolas',
  perfil: 'Minha sala',
};
const KEY = 'voz-mobile-nav-order';
let bar,
  items = [],
  active = '',
  expanded = false,
  order = [],
  drag,
  timer,
  suppressUntil = 0;
try {
  order = JSON.parse(localStorage.getItem(KEY) || '[]');
} catch {}
function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify(order));
  } catch {}
}
function draw() {
  const keys = orderedNavigation(
    items.map((i) => i[0]),
    order,
    defaults,
  );
  const byKey = new Map(items.map((i) => [i[0], i]));
  const link = (key) => {
    const [, label, symbol] = byKey.get(key);
    return `<a href="#/${key}" data-nav-key="${key}" class="mobile-nav-item ${key === active ? 'active' : ''} ${key === drag?.key && drag.active ? 'is-dragging' : ''}" aria-label="${h(label)}" title="Segure e arraste para reorganizar; Alt + setas pelo teclado" ${key === active ? 'aria-current="page"' : ''}><span class="mobile-nav-icon">${icon(symbol)}</span><span>${h(labels[key] || label)}</span></a>`;
  };
  bar.hidden = !keys.length;
  bar.classList.toggle('expanded', expanded);
  bar.innerHTML = `<div id="mobile-nav-extra" class="mobile-nav-extra" ${expanded ? '' : 'hidden'}>${keys.slice(4).map(link).join('')}<p class="mobile-nav-help">Segure e arraste para mudar a ordem.</p></div><div class="mobile-nav-main">${keys.slice(0, 4).map(link).join('')}<button type="button" class="mobile-nav-item" data-nav-toggle aria-expanded="${expanded}" aria-controls="mobile-nav-extra" aria-label="${expanded ? 'Fechar áreas' : 'Mais áreas'}"><span class="mobile-nav-icon">${icon(expanded ? 'x' : 'layout-grid')}</span><span>${expanded ? 'Fechar' : 'Mais'}</span></button></div>`;
  document.body.classList.toggle('has-mobile-navigation', !!keys.length);
  refreshIcons();
}
function install() {
  bar = document.createElement('nav');
  bar.className = 'mobile-navigation';
  bar.setAttribute('aria-label', 'Navegação no celular');
  document.body.append(bar);
  let sizeFrame = 0;
  new ResizeObserver(() => {
    cancelAnimationFrame(sizeFrame);
    sizeFrame = requestAnimationFrame(() => {
      const height = Math.ceil(bar.getBoundingClientRect().height) + 'px';
      if (document.body.style.getPropertyValue('--mobile-nav-height') !== height)
        document.body.style.setProperty('--mobile-nav-height', height);
    });
  }).observe(bar);
  bar.addEventListener('click', (event) => {
    if (Date.now() < suppressUntil) {
      event.preventDefault();
      event.stopPropagation();
      return;
    }
    if (event.target.closest('[data-nav-toggle]')) {
      expanded = !expanded;
      draw();
    }
  });
  bar.addEventListener('pointerdown', (event) => {
    const target = event.target.closest('[data-nav-key]');
    if (!target || event.button !== 0) return;
    clearTimeout(timer);
    const start = {
      key: target.dataset.navKey,
      x: event.clientX,
      y: event.clientY,
      id: event.pointerId,
    };
    drag = { ...start, active: false };
    timer = setTimeout(() => {
      if (!drag) return;
      drag.active = true;
      expanded = true;
      bar.setPointerCapture(start.id);
      draw();
    }, 350);
  });
  bar.addEventListener(
    'pointermove',
    (event) => {
      if (!drag) return;
      if (!drag.active) {
        if (Math.hypot(event.clientX - drag.x, event.clientY - drag.y) > 10) {
          clearTimeout(timer);
          drag = null;
        }
        return;
      }
      event.preventDefault();
      const target = document
        .elementFromPoint(event.clientX, event.clientY)
        ?.closest('[data-nav-key]');
      if (!target || !bar.contains(target) || target.dataset.navKey === drag.key) return;
      const keys = orderedNavigation(
        items.map((i) => i[0]),
        order,
        defaults,
      );
      order = moveNavigation(keys, drag.key, target.dataset.navKey);
      save();
      draw();
    },
    { passive: false },
  );
  const finish = () => {
    clearTimeout(timer);
    if (!drag) return;
    if (drag.active) {
      suppressUntil = Date.now() + 500;
      if (bar.hasPointerCapture(drag.id)) bar.releasePointerCapture(drag.id);
      drag = null;
      draw();
    } else drag = null;
  };
  bar.addEventListener('pointerup', finish);
  bar.addEventListener('pointercancel', finish);
  bar.addEventListener('contextmenu', (e) => {
    if (e.target.closest('[data-nav-key]')) e.preventDefault();
  });
  bar.addEventListener('keydown', (event) => {
    const key = event.target.closest('[data-nav-key]')?.dataset.navKey;
    if (event.key === 'Escape') {
      expanded = false;
      draw();
      return;
    }
    if (!key || !event.altKey || !['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
    event.preventDefault();
    const keys = orderedNavigation(
      items.map((i) => i[0]),
      order,
      defaults,
    );
    const target = keys[keys.indexOf(key) + (event.key === 'ArrowLeft' ? -1 : 1)];
    if (target) {
      order = moveNavigation(keys, key, target);
      save();
      draw();
      bar.querySelector(`[data-nav-key="${key}"]`)?.focus();
    }
  });
  window.addEventListener('hashchange', () => {
    expanded = false;
    draw();
  });
  window.addEventListener('voz-local-cleared', (event) => {
    if (event.detail?.sessionOnly) return;
    order = [];
    expanded = false;
    draw();
  });
}
export function renderMobileNavigation(nextItems, area) {
  if (!bar) install();
  items = nextItems;
  active = ['versoes', 'termos'].includes(area)
    ? 'transparencia'
    : area === 'detalhe'
      ? 'direitos'
      : area;
  draw();
}
