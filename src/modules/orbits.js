import data from './orbits-data.json';
import { drawSolid, menuModels, orbitSpeed } from './orbit-models.js';

const models = menuModels(data);
let dispose;

// O toque curto continua visível depois de abrir a aba, sem atrasar o link.
function bindInteraction(canvas, model, signal) {
  const link = canvas.closest('a');
  let mouse = false,
    keyboard = false,
    touching = false,
    release;
  function sync() {
    model.hover = mouse || keyboard || touching;
    canvas.classList.toggle('orbit-engaged', model.hover);
  }
  function cancelTouch() {
    clearTimeout(release);
    touching = false;
    sync();
  }
  function listen(event, handler) {
    link.addEventListener(event, handler, { signal, passive: true });
  }
  listen('pointerenter', (e) => {
    if (e.pointerType === 'mouse') {
      mouse = true;
      sync();
    }
  });
  listen('pointerleave', (e) => {
    if (e.pointerType === 'mouse') {
      mouse = false;
      sync();
    }
  });
  listen('pointerdown', (e) => {
    if (e.pointerType === 'mouse') return;
    clearTimeout(release);
    touching = true;
    sync();
  });
  listen('pointerup', (e) => {
    if (e.pointerType !== 'mouse') release = setTimeout(cancelTouch, 360);
  });
  listen('focus', () => {
    keyboard = link.matches(':focus-visible');
    sync();
  });
  listen('blur', () => {
    keyboard = false;
    sync();
  });
  function reset() {
    mouse = keyboard = false;
    cancelTouch();
    model.k = 0;
  }
  listen('pointercancel', reset);
  window.addEventListener('blur', reset, { signal });
  signal.addEventListener('abort', reset, { once: true });
}

export function orbits(nav) {
  dispose?.();
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const listeners = new AbortController();
  const { signal } = listeners;
  const all = [];
  for (const c of nav.querySelectorAll('canvas[data-orbit]')) {
    const name = c.dataset.orbit;
    const ctx = c.getContext('2d');
    if (!ctx || !models[name]) continue;
    const v = { ctx, name, pts: models[name], hover: false, k: 0 };
    bindInteraction(c, v, signal);
    all.push(v);
  }
  if (!all.length) return;
  let last = -100,
    frame,
    visible = true;
  function draw(t) {
    frame = undefined;
    if (document.hidden || !visible) return;
    if (!reduced.matches) frame = requestAnimationFrame(draw);
    if (t - last < 42) return;
    last = t;
    const color = document.documentElement.dataset.theme === 'dark' ? '#ff2835' : '#bd0011';
    for (const v of all) {
      const { ctx, pts, name } = v;
      v.k = reduced.matches ? 0 : v.k + (Number(v.hover) - v.k) * 0.24;
      ctx.clearRect(0, 0, 100, 100);
      ctx.fillStyle = ctx.strokeStyle = color;
      if (name === 'trabalhos' || name === 'estatisticas') {
        drawSphere(ctx, pts, t, v.k, name === 'estatisticas');
        continue;
      }
      if (name === 'direitos' || name === 'transparencia') {
        drawSolid(ctx, pts, t, v.k, name === 'transparencia');
        continue;
      }
      const ang = t * 0.00049;
      const cos = Math.cos(ang),
        sin = Math.sin(ang);
      for (const [x, y, z, size] of pts) {
        const wave = v.k > 0.01 ? Math.sin(t / 210 + y * 0.09) * v.k * 0.9 : 0;
        const a = wave ? Math.cos(ang + wave) : cos;
        const b = wave ? Math.sin(ang + wave) : sin;
        const depth = z * a - x * b;
        const X = 50 + x * a + z * b;
        const Y = 50 - y;
        ctx.globalAlpha = Math.max(0.25, Math.min(1, 0.65 + depth * 0.012));
        ctx.fillRect(X - size / 2, Y - size / 2, size, size);
      }
    }
  }
  function refresh() {
    cancelAnimationFrame(frame);
    last = -100;
    draw(reduced.matches ? 0 : performance.now());
  }
  const observer = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    refresh();
  });
  observer.observe(nav);
  const theme = new MutationObserver(refresh);
  theme.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  document.addEventListener('visibilitychange', refresh, { signal });
  reduced.addEventListener('change', refresh, { signal });
  dispose = () => {
    listeners.abort();
    observer.disconnect();
    theme.disconnect();
    cancelAnimationFrame(frame);
  };
  refresh();
}

// Giro contínuo, ondulação e ligações por proximidade do menu original.
function drawSphere(ctx, pts, t, k, graph) {
  const prev = [];
  for (const [x, y, z, size] of pts) {
    const rot = t * orbitSpeed + Math.sin(t / 210 + y / 10) * k * 0.9;
    const a = Math.cos(rot),
      b = Math.sin(rot);
    const depth = (z * a - x * b) / 40;
    const X = 50 + x * a + z * b + k * 7 * Math.sin(y * 0.3 + t / 110);
    const Y = 50 - y + k * 4 * Math.sin(x / 4 + t / 210);
    ctx.globalAlpha = Math.min(1, Math.max(0.25, 0.65 + depth * 0.45));
    if (graph) {
      for (const [u, w] of prev)
        if (Math.hypot(u - X, w - Y) < 35) {
          ctx.beginPath();
          ctx.moveTo(u, w);
          ctx.lineTo(X, Y);
          ctx.stroke();
        }
      prev.push([X, Y]);
      ctx.beginPath();
      ctx.arc(X, Y, size / 2, 0, Math.PI * 2);
      ctx.fill();
    } else ctx.fillRect(X, Y, size, size);
  }
}
