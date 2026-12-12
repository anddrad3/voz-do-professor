import { motionReduced } from './genie.js';
import { createLiquidSurface } from './liquid-surface.js';
let installed = false;
export function installLiquidReveal() {
  if (installed) return;
  installed = true;
  let current;
  const stop = () => {
    current?.destroy();
    current = null;
  };
  const move = (event) => {
    const surface = event.target.closest('.record-reveal');
    if (
      !surface ||
      surface.classList.contains('reveal-open') ||
      event.target.closest('button') ||
      motionReduced()
    )
      return;
    if (current?.surface !== surface) {
      stop();
      current = createLiquidSurface(surface, () => {
        current = null;
      });
    }
    const image = surface.querySelector(':scope > img');
    if (!image || !current) return;
    const box = image.getBoundingClientRect();
    current.move(
      ((event.clientX - box.left) * image.clientWidth) / box.width,
      ((event.clientY - box.top) * image.clientHeight) / box.height,
    );
  };
  document.addEventListener('pointermove', move, { passive: true });
  document.addEventListener(
    'pointerdown',
    (event) => {
      if (event.pointerType === 'touch') move(event);
    },
    { passive: true },
  );
  window.addEventListener('scroll', stop, { passive: true });
  window.addEventListener('hashchange', stop);
  window.addEventListener('pagehide', stop);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stop();
  });
  matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change', stop);
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') stop();
  });
  document.addEventListener('click', (event) => {
    const button = event.target.closest('[data-reveal-photo]');
    if (!button) return;
    stop();
    const surface = button.closest('.record-reveal');
    const open = button.getAttribute('aria-expanded') !== 'true';
    button.setAttribute('aria-expanded', String(open));
    button.textContent = open ? 'Voltar à imagem' : 'Revelar dados';
    button.setAttribute('aria-label', button.textContent);
    surface.classList.toggle('reveal-open', open);
    surface.querySelector('.record-reveal-info').setAttribute('aria-hidden', String(!open));
  });
}
