// Física da referência (4). O modelo usa metros virtuais, a pista usa pixels CSS.
const cl = (v, a, b) => Math.min(b, Math.max(a, v));
// Velocidade no fim do gesto, em unidades da pista por segundo. Uma pausa
// antes de soltar cancela o impulso mesmo que a mola ainda esteja oscilando.
export function throwVelocity(samples, now, unit) {
  const last = samples.at(-1);
  if (!last || now - last[0] >= 100) return { vx: 0, vy: 0 };
  const from = samples.find(([t]) => last[0] - t <= 110 && last[0] - t >= 8);
  if (!from) return { vx: 0, vy: 0 };
  const gain = (1000 / (unit * (last[0] - from[0]))) * cl((100 - now + last[0]) / 65, 0, 1);
  const dx = (last[1] - from[1]) * gain;
  const dy = (from[2] - last[2]) * gain;
  // Um arremesso lateral rápido também sai um pouco do chão.
  const lift = Math.max(0, Math.abs(dx) - 3) * 0.32;
  const speed = Math.hypot(dx, dy + lift);
  const scale = speed ? (32 * Math.tanh(speed / 32)) / speed : 0;
  return { vx: dx * scale, vy: (dy + lift) * scale };
}

export function reboundSpeed(impactSpeed) {
  // A bola perde parte da energia a cada quique. Evita vibração ao parar.
  if (impactSpeed < 2.4) return 0;
  return impactSpeed * cl(0.38 + impactSpeed * 0.013, 0.38, 0.73);
}

export function runway(node, onTap, reduced, getModel, react) {
  const button = node.querySelector('#tap-bigode');
  let frame = 0,
    drag = null,
    bar,
    unit,
    origin,
    started,
    timer,
    hold,
    skip = false,
    waiting = false,
    fraction = 0,
    placed = false;
  const width = () => Math.max(0, node.parentElement.clientWidth - node.clientWidth);
  const PH = {
    mode: null,
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    gx: 0,
    gy: 0,
    ox: 0,
    oy: 0,
    jx: 0,
    jvx: 0,
    jy: 0,
    jvy: 0,
    tilt: 0,
    bounces: 0,
    energy: 0,
    squeak: 0,
  };
  const RPX = 0.012;
  let hist = [];
  const flick = () => {
    const t = performance.now(),
      a = hist[0],
      b = hist[hist.length - 1];
    if (!a || t - b[0] > 80 || b[0] - a[0] < 8) return 0;
    return cl(((b[1] - a[1]) / (b[0] - a[0])) * 1000 * RPX, -24, 24);
  };
  function box() {
    return {
      L: -origin.left / unit,
      R: (innerWidth - origin.right) / unit,
      T: origin.top / unit,
      F: (origin.bottom - innerHeight) / unit,
    };
  }
  function impact(n, v) {
    PH.bounces++;
    PH.energy += v;
    const a = Math.min(5.5, v * 0.3);
    if (n === 'y') PH.jvy += a;
    else PH.jvx += a;
  }
  function physStep(dt) {
    const B = box(),
      n = Math.max(1, Math.ceil(dt * 240)),
      h = dt / n;
    for (let i = 0; i < n; i++) {
      if (PH.mode === 'held') {
        const gx = cl(PH.gx, B.L - 0.15, B.R + 0.15),
          gy = cl(PH.gy, B.F, B.T),
          k = 230,
          c = 2 * 0.62 * Math.sqrt(k);
        PH.vx += (k * (gx - PH.x) - c * PH.vx) * h;
        PH.vy += (k * (gy - PH.y) - c * PH.vy - 9) * h;
        PH.x += PH.vx * h;
        PH.y += PH.vy * h;
      } else if (PH.mode === 'fly') {
        PH.vy -= 34 * h;
        PH.vx *= 1 - 0.12 * h;
        PH.x += PH.vx * h;
        PH.y += PH.vy * h;
        if (PH.x < B.L) {
          PH.x = B.L;
          if (PH.vx < 0) {
            impact('x', -PH.vx);
            PH.vx = -PH.vx * 0.78;
          }
        }
        if (PH.x > B.R) {
          PH.x = B.R;
          if (PH.vx > 0) {
            impact('x', PH.vx);
            PH.vx = -PH.vx * 0.78;
          }
        }
        if (PH.y > B.T) {
          PH.y = B.T;
          if (PH.vy > 0) {
            impact('y', PH.vy * 0.6);
            PH.vy = -PH.vy * 0.6;
          }
        }
        const floor =
          bar && PH.x >= 0 && PH.x <= width() / unit && PH.y - PH.vy * h >= -0.001 ? 0 : B.F;
        if (PH.y < floor) {
          PH.y = floor;
          if (PH.vy < 0) {
            const v = -PH.vy;
            const rebound = reboundSpeed(v);
            if (!rebound) {
              PH.vy = 0;
              if (Math.abs(PH.vx) < 0.6) land();
              else PH.vx *= Math.exp(-h * 9);
            } else {
              impact('y', v);
              PH.vy = rebound;
              PH.vx *= 0.82;
            }
          } else if (PH.vy === 0) {
            PH.vx *= Math.exp(-h * 9);
            if (Math.abs(PH.vx) < 0.6) land();
          }
        }
      } else break;
    }
  }

  function paint() {
    node.style.translate = `${PH.x * unit}px ${-PH.y * unit}px`;
  }
  function step(now) {
    frame = 0;
    physStep(cl((now - started) / 1000, 0, 0.048));
    started = now;
    if (PH.mode) {
      paint();
      frame = requestAnimationFrame(step);
    }
  }
  function settle() {
    waiting = false;
    if (bar) node.style.left = fraction * width() + 'px';
    node.style.translate = '';
    PH.x = PH.y = PH.vx = PH.vy = 0;
  }
  function land() {
    PH.mode = null;
    paint();
    const energy = PH.energy,
      b = PH.bounces;
    if (bar && PH.y === 0 && PH.x >= 0 && PH.x * unit <= width()) {
      fraction = width() ? (PH.x * unit) / width() : 0;
      placed = true;
      settle();
    } else {
      waiting = true;
      timer = setTimeout(() => {
        const from = node.getBoundingClientRect();
        settle();
        const to = node.getBoundingClientRect();
        if (!reduced.matches)
          node.animate(
            [
              { transform: `translate(${from.left - to.left}px,${from.top - to.top}px)` },
              { transform: 'translate(0,0)' },
            ],
            { duration: 650, easing: 'cubic-bezier(.22,1.18,.36,1)' },
          );
      }, 4000);
    }
    if (!reduced.matches)
      hold = setTimeout(
        () => react(energy > 55 || b > 6 ? 'dizzy' : energy > 22 ? 'angry' : 'smile'),
        220,
      );
  }
  function stop() {
    clearTimeout(timer);
    clearTimeout(hold);
    cancelAnimationFrame(frame);
    frame = 0;
    PH.mode = null;
    drag = null;
    node.classList.remove('held');
    getModel()?.release(0);
  }
  const observer = new ResizeObserver(() => {
    if (!drag && !frame && !waiting && bar) settle();
  });
  function attach(track) {
    observer.disconnect();
    stop();
    bar = track;
    settle();
    if (bar) observer.observe(bar);
  }
  function grab() {
    if (!drag || drag.spin || PH.mode === 'held') return;
    getModel()?.stop();
    skip = true;
    PH.mode = 'held';
    PH.gx = PH.x;
    PH.gy = PH.y;
    PH.bounces = PH.energy = 0;
    PH.jvy -= 2.5;
    node.classList.add('held');
    started = performance.now();
    frame = requestAnimationFrame(step);
  }
  button.onpointerdown = (e) => {
    if (!e.isPrimary || e.button !== 0 || drag) return;
    const pos = node.getBoundingClientRect(),
      catching = !!PH.mode || waiting || node.getAnimations().length > 0;
    stop();
    waiting = false;
    node.getAnimations().forEach((a) => a.cancel());
    node.style.translate = '';
    if (bar) node.style.left = '0px';
    origin = node.getBoundingClientRect();
    unit = Math.max(50, innerHeight / 15);
    PH.x = (pos.left - origin.left) / unit;
    PH.y = (origin.top - pos.top) / unit;
    PH.vx = PH.vy = 0;
    paint();
    const t = performance.now();
    skip = false;
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, lx: e.clientX, ox: PH.x, oy: PH.y, t };
    hist = [[t, e.clientX, e.clientY]];
    button.setPointerCapture(e.pointerId);
    if (catching) grab();
    else hold = setTimeout(grab, 200);
  };
  button.onpointermove = (e) => {
    const d = drag;
    if (!d || d.id !== e.pointerId) return;
    const dx = e.clientX - d.x,
      dy = e.clientY - d.y,
      t = performance.now();
    if (!d.spin && !PH.mode && Math.hypot(dx, dy) > 4) {
      if (Math.abs(dx) > Math.abs(dy) * 1.2 && t - d.t < 200 && getModel()) {
        d.spin = true;
        skip = true;
        clearTimeout(hold);
      } else grab();
    }
    hist.push([t, e.clientX, e.clientY]);
    while (hist.length > 2 && t - hist[0][0] > 110) hist.shift();
    if (d.spin) {
      getModel().turn(e.clientX - d.lx);
      d.lx = e.clientX;
    }
    if (PH.mode === 'held') {
      PH.gx = d.ox + dx / unit;
      PH.gy = d.oy - dy / unit;
    }
  };
  function release(e) {
    if (!drag || drag.id !== e.pointerId) return;
    clearTimeout(hold);
    if (drag.spin) getModel()?.release(reduced.matches ? 0 : flick());
    drag = null;
    node.classList.remove('held');
    if (PH.mode === 'held') {
      if (reduced.matches) {
        stop();
        settle();
        return;
      }
      const now = performance.now();
      const last = hist.at(-1);
      if (e.type === 'pointerup' && (e.clientX !== last[1] || e.clientY !== last[2]))
        hist.push([now, e.clientX, e.clientY]);
      const velocity = throwVelocity(e.type === 'pointerup' ? hist : [], now, unit);
      PH.vx = velocity.vx;
      PH.vy = velocity.vy;
      started = now;
      PH.mode = 'fly';
    } else settle();
  }
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture'])
    button.addEventListener(ev, release);
  button.onclick = (e) => {
    if (!skip || !e.detail) onTap(e);
  };
  window.addEventListener('resize', () => {
    if (!drag && (frame || waiting)) {
      stop();
      settle();
    }
  });
  return {
    attach,
    PH,
    busy: () => !!drag || !!frame || waiting,
    destination: () => {
      fraction = placed ? Math.round(fraction) : Number(fraction < 0.5);
      placed = false;
      return fraction * width();
    },
  };
}
