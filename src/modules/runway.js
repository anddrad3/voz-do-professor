// The bar is the ground. Only a fraction survives resizing or a dock redraw.
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
let fraction = 0,
  placed = false,
  drag = null,
  frame = 0,
  skipClick = false,
  observer;
export function runway(node, onTap, reduced) {
  const button = node.querySelector('button');
  const width = () => Math.max(0, node.parentElement.clientWidth - node.clientWidth);
  const set = (x, y, w) => {
    fraction = w ? clamp(x / w, 0, 1) : 0;
    node.style.left = fraction * w + 'px';
    node.style.translate = '0 ' + Math.min(0, y) + 'px';
  };
  function reset() {
    cancelAnimationFrame(frame);
    frame = 0;
    drag = null;
    node.style.translate = '';
    node.classList.remove('held');
    observer.disconnect();
  }
  function attach(bar) {
    reset();
    if (!bar) {
      node.style.left = '0px';
      return;
    }
    node.style.left = fraction * width() + 'px';
    observer.observe(bar);
  }
  observer = new ResizeObserver(() => {
    if (!frame && !drag && node.closest('#runway')) node.style.left = fraction * width() + 'px';
  });
  button.onpointerdown = (e) => {
    if (!node.closest('#runway') || !e.isPrimary || e.button !== 0) return;
    const box = node.getBoundingClientRect(),
      parent = node.parentElement.getBoundingClientRect();
    cancelAnimationFrame(frame);
    frame = 0;
    node.getAnimations().forEach((a) => a.cancel());
    skipClick = false;
    const x = box.left - parent.left,
      y = box.bottom - parent.top - 6;
    drag = {
      id: e.pointerId,
      x,
      y,
      startX: e.clientX,
      startY: e.clientY,
      ox: x,
      oy: y,
      t: performance.now(),
      vx: 0,
      vy: 0,
    };
    set(x, y, width());
    button.setPointerCapture(e.pointerId);
  };
  button.onpointermove = (e) => {
    const d = drag;
    if (!d || d.id !== e.pointerId) return;
    const dx = e.clientX - d.startX,
      dy = e.clientY - d.startY;
    if (!skipClick && Math.hypot(dx, dy) < 5) return;
    skipClick = true;
    placed = true;
    node.classList.add('held');
    const now = performance.now(),
      dt = Math.max(8, now - d.t),
      w = width();
    const x = clamp(d.ox + dx, 0, w),
      y = clamp(
        d.oy + dy,
        Math.min(0, node.clientHeight - node.parentElement.getBoundingClientRect().top),
        0,
      );
    d.vx = (x - d.x) / dt;
    d.vy = (y - d.y) / dt;
    Object.assign(d, { x, y, t: now });
    set(x, y, w);
  };
  function release(e) {
    if (!drag || drag.id !== e.pointerId) return;
    let { x, y, t, vx, vy } = drag;
    drag = null;
    node.classList.remove('held');
    if (reduced.matches || e.type !== 'pointerup') {
      set(x, 0, width());
      return;
    }
    let last = performance.now();
    if (last - t > 90 || !skipClick) vx = vy = 0;
    vx = clamp(vx, -2, 2);
    vy = clamp(vy, -2.1, 1);
    if (Math.abs(vx) > 0.25 && y >= -2) vy = Math.min(vy, -0.56);
    const step = (now) => {
      const w = width(),
        dt = Math.min(32, now - last);
      last = now;
      const top = Math.min(0, node.clientHeight - node.parentElement.getBoundingClientRect().top);
      x += vx * dt;
      vy += 0.0045 * dt;
      y += vy * dt;
      if (x < 0 || x > w) vx *= -0.47;
      if (y < top) {
        y = top;
        vy = Math.abs(vy) * 0.34;
      }
      x = clamp(x, 0, w);
      set(x, y, w);
      frame = y < 0 ? requestAnimationFrame(step) : 0;
    };
    frame = requestAnimationFrame(step);
  }
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture'])
    button.addEventListener(ev, release);
  button.onclick = (e) => {
    if (node.closest('#runway') && (!skipClick || !e.detail)) onTap(e);
  };
  return {
    attach,
    busy: () => !!drag || !!frame,
    destination: () => {
      fraction = placed ? Math.round(fraction) : Number(fraction < 0.5);
      placed = false;
      return fraction * width();
    },
  };
}
