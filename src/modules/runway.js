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

export const RETURN_DELAY = 4000;
export function walkStep(pos, target, seconds, dir = 1) {
  const dx = target.x - pos.x,
    dy = target.y - pos.y;
  const distance = Math.hypot(dx, dy);
  const travel = 210 * seconds;
  const ratio = distance ? Math.min(1, travel / distance) : 1;
  return {
    x: pos.x + dx * ratio,
    y: pos.y + dy * ratio,
    dir: Math.abs(dx) > 1 ? Math.sign(dx) : dir,
    arrived: ratio === 1,
  };
}

// O palco e a barra são âncoras. O iframe permanece montado enquanto a SPA muda de rota.
export function runway(node, model, onTap, reduced, signal) {
  const button = node.querySelector('#tap-bigode');
  let dock,
    lab,
    frame = 0,
    timer = 0,
    fade,
    syncFrame = 0;
  let drag = null,
    phase = 'home',
    last = 0,
    dir = 1,
    x = 0,
    y = 0,
    vx = 0,
    vy = 0,
    unit = 50,
    size = 48;
  const busy = () => !!drag || phase !== 'home';
  const inMenu = () => !lab && dock.dataset.mode === 'menu';
  const home = () =>
    lab || (inMenu() ? document.querySelector('#bigode-seat') : dock.querySelector('#runway'));
  const destination = () => {
    const rect = home().getBoundingClientRect();
    if (!lab && !inMenu()) {
      const shell = dock.querySelector('.dock-shell');
      rect.y -= shell.getBoundingClientRect().top - dock.getBoundingClientRect().top;
    }
    return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2, size: rect.width };
  };
  function paint() {
    node.style.transform = `translate3d(${x - size / 2}px,${y - size / 2}px,0)`;
  }
  function resize(length) {
    size = length;
    node.style.setProperty('--size', size + 'px');
    node.style.setProperty('--scale', size / 256);
  }
  let watchdog;
  function resetGesture() {
    const held = drag;
    drag = null;
    suppress = true;
    if (held && button.hasPointerCapture(held.id)) button.releasePointerCapture(held.id);
    if (held?.spin) model.send('release', { speed: 0 });
    settle();
  }
  document.addEventListener('visibilitychange', resetGesture, { signal });
  for (const event of ['blur', 'pagehide']) window.addEventListener(event, resetGesture, { signal });
  function setPhase(next) {
    if (next === 'home' || next === 'held') {
      clearTimeout(watchdog);
      watchdog = null;
    } else if (!watchdog) watchdog = setTimeout(resetGesture, 8000);
    phase = next;
    node.dataset.phase = next;
  }
  function sync() {
    if (!dock?.isConnected || !home()?.isConnected) return;
    node.hidden = !lab && dock.dataset.mode === 'blocked';
    if (node.hidden) return;
    const seat = document.querySelector('#bigode-seat');
    seat.tabIndex = lab ? 0 : -1;
    seat.setAttribute('aria-hidden', String(!lab));
    button.setAttribute(
      'aria-label',
      inMenu()
        ? 'Abrir o chat com o Bigode. Mantenha pressionado para brincar.'
        : 'Bigode · Mantenha pressionado ou use Enter para abrir bastidores',
    );
    if (busy()) return;
    const target = destination();
    if (!target.size) return;
    if (size !== target.size || !node.style.getPropertyValue('--size')) resize(target.size);
    x = target.x;
    y = target.y;
    paint();
  }
  function schedule() {
    if (!syncFrame)
      syncFrame = requestAnimationFrame(() => {
        syncFrame = 0;
        sync();
        // A entrada Genie transforma o palco sem disparar ResizeObserver.
        if (lab?.isConnected && !busy()) {
          for (let el = lab; el; el = el.parentElement) {
            if (
              el
                .getAnimations()
                .some(
                  (a) => a.playState === 'running' && a.effect.getTiming().iterations !== Infinity,
                )
            ) {
              schedule();
              break;
            }
          }
        }
      });
  }
  function cancel() {
    clearTimeout(timer);
    cancelAnimationFrame(frame);
    frame = 0;
    fade?.cancel();
    fade = null;
    if (phase === 'walk') model.send('walkStop');
    if (phase === 'held' || phase === 'fly') model.send('motion');
  }
  function settle() {
    cancel();
    setPhase('home');
    vx = vy = 0;
    sync();
  }
  function arriveSoftly() {
    setPhase('fade');
    fade = node.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 130, fill: 'forwards' });
    fade.onfinish = () => {
      settle();
      fade = node.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 130 });
    };
  }
  function walk(now) {
    if (reduced.matches) {
      cancel();
      arriveSoftly();
      return;
    }
    const target = destination();
    const next = walkStep({ x, y }, target, cl((now - last) / 1000, 0, 0.09), dir);
    last = now;
    if (phase !== 'walk' || dir !== next.dir) {
      dir = next.dir;
      setPhase('walk');
      model.send('walkStart', { dir });
    }
    x = next.x;
    y = next.y;
    paint();
    if (next.arrived) settle();
    else frame = requestAnimationFrame(walk);
  }
  function returnHome() {
    cancel();
    if (reduced.matches) {
      arriveSoftly();
      return;
    }
    setPhase('waiting');
    last = performance.now();
    walk(last);
  }
  function bound() {
    const edge = size / 2;
    x = cl(x, edge, Math.max(edge, innerWidth - edge));
    y = cl(y, edge, Math.max(edge, innerHeight - edge));
  }
  function rest() {
    setPhase('waiting');
    model.send('motion');
    // Fora da casa, mantenha a área de escrita e as ações da IA livres.
    if (!lab) {
      const bar = (
        inMenu() ? document.querySelector('.menu-control') : dock.querySelector('.dock-shell')
      ).getBoundingClientRect();
      if (x >= bar.left - size / 2 && x <= bar.right + size / 2 && y > bar.top - size / 2)
        y = bar.top - size / 2 - 4;
    }
    bound();
    paint();
  }
  function fly(now) {
    const dt = cl((now - last) / 1000, 0, 0.05);
    last = now;
    const steps = Math.max(1, Math.ceil(dt * 120)),
      h = dt / steps;
    const floor = innerHeight - size / 2;
    for (let i = 0; i < steps; i++) {
      vy -= 34 * h;
      vx *= 1 - 0.12 * h;
      x += vx * unit * h;
      y -= vy * unit * h;
      if ((x < size / 2 && vx < 0) || (x > innerWidth - size / 2 && vx > 0)) {
        model.send('impact', { axis: 'x', speed: Math.abs(vx) });
        vx *= -0.78;
      }
      if (y < size / 2 && vy > 0) {
        model.send('impact', { axis: 'y', speed: vy * 0.6 });
        vy *= -0.6;
      }
      if (y >= floor && vy < 0) {
        const speed = -vy;
        vy = reboundSpeed(speed);
        if (vy) {
          model.send('impact', { axis: 'y', speed });
          vx *= 0.82;
        } else {
          vx *= Math.exp(-9 * h);
          if (Math.abs(vx) < 0.6) {
            rest();
            return;
          }
        }
      }
      bound();
    }
    paint();
    model.send('motion', { phase, vx, vy });
    frame = requestAnimationFrame(fly);
  }
  function grab() {
    if (!drag || drag.spin || phase === 'held') return;
    model.send('stop');
    setPhase('held');
    if (!reduced.matches) model.send('motion', { phase });
  }
  let suppress = false;
  // O botão de enviar pode ocupar o ponto do toque antes do clique sintetizado.
  function guardTouch(e) {
    if (e.pointerType!=='touch') return;
    const {clientX,clientY}=e;
    const controller=new AbortController();
    const release=()=>controller.abort();
    const options={capture:true,signal:controller.signal};
    window.addEventListener('pointerdown',release,options);
    window.addEventListener('click',event=>{
      if (!event.detail || Math.hypot(event.clientX-clientX,event.clientY-clientY)>12) return;
      release();
      event.preventDefault();
      event.stopImmediatePropagation();
    },options);
    setTimeout(release,450);
  }
  function activate(e) {
    settle();
    if (inMenu()) home().click();
    else if (!lab && dock.classList.contains('reading')) dock.dispatchEvent(new Event('bigode-open'));
    else onTap(e);
  }
  function longPress() {
    if (!drag || drag.moved) return;
    drag = null;
    suppress = true;
    settle();
    location.hash = '#/bastidores';
  }
  button.oncontextmenu = (event) => event.preventDefault();
  button.onpointerdown = (e) => {
    if (drag || e.button !== 0 || !e.isPrimary) return;
    const catching = busy();
    cancel();
    suppress = false;
    model.send('gesture');
    const now = performance.now();
    drag = {
      moved: false,
      id: e.pointerId,
      ox: x,
      oy: y,
      px: e.clientX,
      py: e.clientY,
      lx: e.clientX,
      time: now,
      hist: [[now, e.clientX, e.clientY]],
    };
    e.currentTarget.setPointerCapture(e.pointerId);
    if (catching) grab();
    timer = setTimeout(longPress, 550);
  };
  button.onpointermove = (e) => {
    if (!drag || drag.id !== e.pointerId) return;
    const dx = e.clientX - drag.px,
      dy = e.clientY - drag.py,
      t = performance.now();
    if (!drag.moved && Math.hypot(dx, dy) < 8) return;
    drag.moved = true;
    if (phase !== 'held' && !drag.spin) {
      clearTimeout(timer);
      if (
        model.ready &&
        !reduced.matches &&
        Math.abs(dx) > Math.abs(dy) * 1.2 &&
        t - drag.time < 200
      )
        drag.spin = true;
      else grab();
    }
    drag.hist.push([t, e.clientX, e.clientY]);
    while (drag.hist.length > 2 && t - drag.hist[0][0] > 110) drag.hist.shift();
    if (drag.spin) {
      model.send('turn', { dx: e.clientX - drag.lx });
      drag.lx = e.clientX;
    } else if (phase === 'held') {
      x = drag.ox + dx;
      y = drag.oy + dy;
      bound();
      paint();
    }
  };
  function release(e) {
    if (!drag || e.pointerId !== drag.id) return;
    clearTimeout(timer);
    const d = drag;
    drag = null;
    const now = performance.now(),
      hist = d.hist,
      end = hist.at(-1);
    if (e.type === 'pointerup' && (end[1] !== e.clientX || end[2] !== e.clientY))
      hist.push([now, e.clientX, e.clientY]);
    unit = Math.max(50, innerHeight / 15);
    const speed = throwVelocity(e.type === 'pointerup' ? hist : [], now, unit);
    suppress = true;
    if (e.type !== 'pointerup') return settle();
    guardTouch(e);
    if (!d.moved && Math.hypot(e.clientX - d.px, e.clientY - d.py) < 8) return activate(e);
    if (d.spin) model.send('release', { speed: cl(speed.vx * unit * 0.012, -24, 24) });
    if (phase !== 'held') {
      sync();
      return;
    }
    const homePos = destination();
    if (Math.hypot(x - homePos.x, y - homePos.y) < 8) {
      settle();
      return;
    }
    timer = setTimeout(returnHome, RETURN_DELAY);
    vx = speed.vx;
    vy = speed.vy;
    if (reduced.matches || Math.hypot(vx, vy) < 2.2) {
      rest();
      return;
    }
    last = now;
    setPhase('fly');
    frame = requestAnimationFrame(fly);
  }
  for (const event of ['pointerup', 'pointercancel', 'lostpointercapture'])
    button.addEventListener(event, release);
  button.onclick = (e) => {
    if (suppress && e.detail) return;
    activate(e);
  };
  const observer = new ResizeObserver(sync);
  const changed = new MutationObserver(schedule);
  window.addEventListener(
    'resize',
    () => {
      if (busy()) {
        bound();
        paint();
      } else schedule();
    },
    { signal },
  );
  window.visualViewport?.addEventListener('resize', schedule, { signal });
  reduced.addEventListener(
    'change',
    () => {
      if (reduced.matches && busy() && !drag) returnHome();
    },
    { signal },
  );
  signal.addEventListener('abort', () => {
    clearTimeout(watchdog);
    cancel();
    cancelAnimationFrame(syncFrame);
    changed.disconnect();
    observer.disconnect();
  });
  function attach(root, slot) {
    dock = root;
    lab = slot;
    drag = null;
    observer.disconnect();
    changed.disconnect();
    node.classList.toggle('lab-mode', !!lab);
    if (lab) observer.observe(lab);
    observer.observe(root);
    observer.observe(root.querySelector('.dock-shell'));
    changed.observe(root, { attributes: true, attributeFilter: ['data-mode', 'style', 'class'] });
    root.addEventListener('dock-settled', schedule, { signal });
    // A largura dos rótulos move o assento sem mudar o diâmetro dele.
    const seat = document.querySelector('#bigode-seat');
    observer.observe(seat);
    observer.observe(seat.closest('.menu-control'));
    settle();
    schedule();
  }
  return { attach, busy, sync: schedule };
}
