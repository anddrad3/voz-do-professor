import { motionReduced } from './genie.js';
let installed = false;
export function installLiquidReveal() {
  if (installed) return;
  installed = true;
  let frame = 0,
    pending,
    current;
  const flow = () => {
    frame = 0;
    if (!pending?.surface.isConnected || motionReduced() || document.hidden) return;
    const { surface, x, y } = pending;
    const box = surface.getBoundingClientRect();
    if (current?.surface !== surface) current = { surface, x, y };
    current.x += (x - current.x) * 0.22;
    current.y += (y - current.y) * 0.22;
    const distance = Math.hypot(x - current.x, y - current.y);
    surface.style.setProperty('--reveal-x', `${current.x - box.left}px`);
    surface.style.setProperty('--reveal-y', `${current.y - box.top}px`);
    surface.style.setProperty('--reveal-w', `${175 + Math.min(45, distance * 0.2)}px`);
    surface.style.setProperty('--reveal-h', `${135 - Math.min(22, distance * 0.1)}px`);
    if (distance > 0.4) frame = requestAnimationFrame(flow);
  };
  document.addEventListener(
    'pointermove',
    (event) => {
      const surface = event.target.closest('.record-reveal');
      if (!surface || event.pointerType === 'touch' || motionReduced()) return;
      pending = { surface, x: event.clientX, y: event.clientY };
      if (frame) return;
      frame = requestAnimationFrame(flow);
    },
    { passive: true },
  );
  document.addEventListener('click', (event) => {
    const button = event.target.closest('[data-reveal-photo]');
    if (!button) return;
    const surface = button.closest('.record-reveal');
    const open = button.getAttribute('aria-expanded') !== 'true';
    button.setAttribute('aria-expanded', String(open));
    button.textContent = open ? 'Voltar à imagem' : 'Revelar dados';
    button.setAttribute('aria-label', button.textContent);
    surface.classList.toggle('reveal-open', open);
    surface.querySelector('.record-reveal-info').setAttribute('aria-hidden', String(!open));
  });
}
