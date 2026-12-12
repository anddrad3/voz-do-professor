import { icon, refreshIcons } from '../ui.js';
import './instagram-phone-controls.css';

const controls = [
  ['plane', 'Modo avião'],
  ['wifi', 'Wi-Fi'],
  ['bluetooth', 'Bluetooth'],
  ['signal', 'Dados móveis'],
  ['moon', 'Foco'],
  ['lock-keyhole', 'Bloquear rotação'],
];
export function phoneSystem(root) {
  let open = false,
    start,
    swiped = false,
    brightness = 100;
  const enabled = new Set(['wifi', 'bluetooth', 'signal']);
  const abort = new AbortController();
  const options = { signal: abort.signal };
  function sync() {
    root.querySelector('.ig-control-center')?.toggleAttribute('hidden', !open);
    const app = root.querySelector('.ig-app');
    if (app) app.inert = open;
    root.querySelector('[data-system="open"]')?.setAttribute('aria-expanded', String(open));
    root.style.setProperty('--ig-dim', String((100 - brightness) / 100));
  }
  function close() {
    open = false;
    sync();
    root.querySelector('[data-system="open"]')?.focus({ preventScroll: true });
  }
  root.addEventListener(
    'click',
    (event) => {
      const button = event.target.closest('[data-system]');
      if (!button) return;
      const action = button.dataset.system;
      if (action === 'open' && swiped) {
        swiped = false;
        return;
      }
      if (action === 'open') {
        open = !open;
        sync();
        if (open) root.querySelector('[data-system="close"]').focus({ preventScroll: true });
      } else if (action === 'close') close();
      else {
        enabled.has(action) ? enabled.delete(action) : enabled.add(action);
        button.setAttribute('aria-pressed', String(enabled.has(action)));
      }
    },
    options,
  );
  root.addEventListener(
    'input',
    (event) => {
      if (!event.target.matches('[data-phone-brightness]')) return;
      brightness = Math.max(35, Math.min(100, Number(event.target.value) || 100));
      root.querySelector('[data-brightness-value]').textContent = brightness + '%';
      sync();
    },
    options,
  );
  root.addEventListener(
    'keydown',
    (event) => {
      if (open && event.key === 'Escape') {
        event.preventDefault();
        close();
      }
    },
    options,
  );
  root.addEventListener(
    'pointerdown',
    (event) => {
      swiped = false;
      start = event.target.closest('.ig-status') ? { y: event.clientY, id: event.pointerId } : null;
      if (start) event.target.closest('.ig-status').setPointerCapture(event.pointerId);
    },
    options,
  );
  root.addEventListener(
    'pointerup',
    (event) => {
      if (start?.id === event.pointerId && event.clientY - start.y > 25) {
        swiped = true;
        open = true;
        sync();
        root.querySelector('[data-system="close"]').focus({ preventScroll: true });
      }
      start = null;
    },
    options,
  );
  root.addEventListener(
    'pointercancel',
    () => {
      start = null;
    },
    options,
  );
  return {
    status: () =>
      `<button type="button" class="ig-status" data-system="open" aria-expanded="${open}" aria-label="Abrir central de controle ilustrativa"><time data-device-clock></time><span class="ig-island" aria-hidden="true"></span><span class="ig-status-indicators" aria-hidden="true"><svg class="ig-cellular" width="18" height="14" viewBox="0 0 20 16" fill="currentColor"><rect x="1" y="11" width="3" height="4" rx="1"/><rect x="6" y="8" width="3" height="7" rx="1"/><rect x="11" y="4" width="3" height="11" rx="1"/><rect x="16" y="1" width="3" height="14" rx="1"/></svg>${icon('wifi')}<b class="ig-battery">100</b></span></button>`,
    panel: () =>
      `<section class="ig-control-center" aria-label="Central de controle ilustrativa" ${open ? '' : 'hidden'}><div class="ig-control-heading"><strong>Central de controle</strong><button type="button" data-system="close" aria-label="Fechar central de controle">${icon('chevron-up')}</button></div><p>Simulação · não altera seu dispositivo</p><div class="ig-control-grid">${controls.map(([key, label]) => `<button type="button" data-system="${key}" aria-pressed="${enabled.has(key)}">${icon(key)}<span>${label}</span></button>`).join('')}</div><label class="ig-brightness">${icon('sun')}<span>Brilho da prévia <output data-brightness-value>${brightness}%</output></span><input type="range" min="35" max="100" value="${brightness}" data-phone-brightness aria-label="Brilho da prévia"></label><div class="ig-control-music">${icon('music')}<strong>Nenhuma reprodução</strong><span>Controles ilustrativos</span></div></section>`,
    sync() {
      sync();
      refreshIcons();
    },
    destroy() {
      abort.abort();
      root.style.removeProperty('--ig-dim');
    },
  };
}
