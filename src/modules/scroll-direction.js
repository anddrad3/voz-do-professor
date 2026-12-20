// Coordenadas do documento, sem considerar a rolagem de modais, mapas ou conversas.
export function scrollState(previous, y) {
  const top = y < 80;
  const delta = y - previous.y;
  if (Math.abs(delta) < 8 && previous.top === top) return previous;
  return { y, top, direction: delta > 0 ? 'down' : 'up' };
}

const listeners = new Set();
let frame = 0,
  current;
function position() {
  return Math.max(
    0,
    Math.min(window.scrollY, document.documentElement.scrollHeight - window.innerHeight),
  );
}
function onScroll() {
  if (frame) return;
  frame = window.requestAnimationFrame(() => {
    frame = 0;
    const next = scrollState(current, position());
    if (next === current) return;
    const changed = next.top !== current.top || next.direction !== current.direction;
    current = next;
    if (changed) listeners.forEach((fn) => fn(current));
  });
}

export function onScrollDirection(fn) {
  if (!listeners.size) {
    const y = position();
    current = { y, top: y < 80, direction: 'down' };
    window.addEventListener('scroll', onScroll, { passive: true });
  }
  listeners.add(fn);
  fn(current);
  return () => {
    listeners.delete(fn);
    if (!listeners.size) {
      window.removeEventListener('scroll', onScroll);
      window.cancelAnimationFrame(frame);
      frame = 0;
    }
  };
}
