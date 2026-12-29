import { icon, refreshIcons } from '../ui.js';
import { state, enabled } from '../api.js';
let current = null,
  rate = 1,
  stopIntro;
const reduced = () => matchMedia('(prefers-reduced-motion:reduce)').matches;
function stop() {
  const job = current;
  current = null;
  if (job) {
    window.speechSynthesis?.cancel();
    job.finish();
  }
}
function read(parts, finish, button) {
  stop();
  const job = (current = { parts, index: 0, finish, button });
  function next() {
    if (current !== job) return;
    if (job.index >= parts.length) {
      current = null;
      finish();
      return;
    }
    const utterance = new SpeechSynthesisUtterance(parts[job.index]);
    job.utterance = utterance;
    utterance.lang = 'pt-BR';
    const voice = speechSynthesis
      .getVoices()
      .find((v) => v.localService && v.lang.startsWith('pt'));
    if (voice) utterance.voice = voice;
    utterance.rate = rate;
    utterance.onend = () => {
      if (job.utterance === utterance) {
        job.index++;
        next();
      }
    };
    utterance.onerror = () => {
      if (current === job && job.utterance === utterance) {
        current = null;
        finish(true);
      }
    };
    speechSynthesis.speak(utterance);
  }
  next();
}
const chunks = (text) => text.match(/.{1,175}(?:\s|$)|\S+/gu) || [];
export function syncSpeed() {
  for (const el of document.querySelectorAll('[data-action=speed]')) {
    el.textContent = String(rate).replace('.', ',') + '×';
    el.setAttribute('aria-label', 'Velocidade ' + el.textContent + '. Toque para alterar.');
  }
}
export function audioAction(el) {
  if (!enabled('audio')) return;
  if (el.dataset.action === 'speed') {
    rate = rate === 1 ? 1.5 : rate === 1.5 ? 2 : 1;
    syncSpeed();
    if (current) {
      const old = current;
      current = null;
      speechSynthesis.cancel();
      read(old.parts.slice(old.index), old.finish, old.button);
    }
    return;
  }
  if (!window.speechSynthesis) throw Error('Leitura em voz alta indisponível.');
  if (current?.button === el) {
    stop();
    return;
  }
  const r = state.records.get(el.dataset.id);
  if (!r) return;
  const text = [...new Set([r.title, r.body, r.summary].filter(Boolean))].join('. ');
  el.innerHTML = icon('square') + 'Parar';
  refreshIcons();
  read(
    chunks(text),
    () => {
      el.innerHTML = icon('play') + 'Ouvir';
      refreshIcons();
    },
    el,
  );
}
export function endPresentation() {
  stopIntro?.();
  stopIntro = null;
  stop();
}
// A apresentação é visual. Só os controles de leitura iniciam a síntese de voz.
export function introduce(main, page, actor) {
  if (!actor || actor.node.hidden || main.querySelector('.guide-notes')) return;
  const stats = page === 'estatisticas';
  if (!stats && page !== 'transparencia') return;
  const title = main.querySelector('h1');
  if (!title) return;
  const lines = stats
    ? [
        'Aqui você acompanha o que a comunidade lê e publica.',
        'Escolha um período para comparar publicações e leituras.',
      ]
    : [
        'Quer saber de onde vem cada informação?',
        'Aqui você encontra as fontes, os compromissos do projeto e as regras de privacidade.',
      ];
  const notes = document.createElement('div');
  notes.className = 'guide-notes';
  notes.dataset.cs = 'skip';
  for (const line of lines) {
    const p = document.createElement('p');
    p.textContent = line;
    notes.append(p);
  }
  title.after(notes);
  if (reduced() || !actor.node.animate || innerHeight < 450 || actor.movement.busy()) return;
  const node = actor.node,
    abort = new AbortController(),
    { signal } = abort;
  const speech = document.createElement('div');
  speech.className = 'guide-verse';
  speech.setAttribute('aria-hidden', 'true');
  speech.dataset.cs = 'skip';
  document.body.append(speech);
  const animations = [];
  let frame;
  function finish() {
    if (signal.aborted) return;
    abort.abort();
    cancelAnimationFrame(frame);
    for (const animation of animations) animation.cancel();
    speech.remove();
    notes.classList.remove('writing');
    node.classList.remove('presenting');
    actor.movement.sync();
    if (stopIntro === finish) stopIntro = null;
  }
  stopIntro = finish;
  const skip = (e) => {
    if (
      e.type !== 'keydown' ||
      ['Escape', 'Tab', 'PageDown', 'End', 'ArrowDown', ' '].includes(e.key)
    )
      finish();
  };
  for (const event of ['wheel', 'touchstart', 'pointerdown', 'resize', 'keydown', 'pagehide'])
    window.addEventListener(event, skip, { passive: true, signal });
  const wait = (ms) =>
    new Promise((resolve) => {
      const timeout = setTimeout(resolve, ms);
      signal.addEventListener(
        'abort',
        () => {
          clearTimeout(timeout);
          resolve();
        },
        { once: true },
      );
    });
  const animate = (el, keys, duration) => {
    const a = el.animate(keys, {
      duration,
      fill: 'forwards',
      easing: 'cubic-bezier(.23,.72,.24,1)',
    });
    animations.push(a);
    return a.finished.catch(() => {});
  };
  async function present() {
    if (signal.aborted || !notes.isConnected || node.hidden) return finish();
    const r = node.getBoundingClientRect();
    if (!r.width) return finish();
    node.classList.add('presenting');
    const mobile = innerWidth < 760,
      size = Math.min(mobile ? 104 : 166, innerWidth * 0.28, innerHeight * 0.25);
    const width = Math.min(335, innerWidth - size - 36);
    const left = (innerWidth - size - width - 4) / 2;
    const mid = Math.max(145, innerHeight * 0.44);
    const pose = (x, y, scale) =>
      'translate3d(' +
      (x - r.width / 2) +
      'px,' +
      (y - r.height / 2) +
      'px,0) scale(' +
      scale +
      ')';
    const home = node.style.transform;
    let last = pose(innerWidth / 2, mid, (size / r.width) * 1.18);
    await animate(
      node,
      [
        { transform: last, opacity: 0 },
        { transform: last, opacity: 1 },
      ],
      320,
    );
    for (let i = 0; i < lines.length && !signal.aborted; i++) {
      const x = i ? innerWidth - left - size / 2 : left + size / 2;
      const next = pose(x, mid, size / r.width);
      actor.play(i ? (stats ? 'thumbs' : 'think') : 'five');
      await animate(
        node,
        [
          { transform: last },
          { transform: pose(innerWidth / 2, mid - 26, (size / r.width) * 1.08), offset: 0.43 },
          { transform: next },
        ],
        i ? 560 : 370,
      );
      if (signal.aborted) return;
      last = next;
      speech.classList.toggle('from-right', !!i);
      speech.style.width = width + 'px';
      speech.style.left = (i ? left : left + size + 4) + 'px';
      speech.style.top = mid + 'px';
      speech.textContent = '';
      await animate(
        speech,
        [
          { transform: 'translateY(-50%) scale(.78)', opacity: 0 },
          { transform: 'translateY(-50%) scale(1)', opacity: 1 },
        ],
        160,
      );
      if (signal.aborted) return;
      const words = lines[i].split(' ');
      for (const word of words) {
        speech.append(document.createTextNode(word + ' '));
        await wait(103);
        if (signal.aborted) return;
      }
      await wait(740);
      if (signal.aborted) return;
      const target = notes.children[i],
        to = target.getBoundingClientRect(),
        from = speech.getBoundingClientRect();
      await animate(
        speech,
        [
          { transform: 'translateY(-50%)', opacity: 1 },
          {
            transform:
              'translate(' + (to.left - from.left) + 'px,' + (to.top - mid) + 'px) scale(.72)',
            opacity: 0,
          },
        ],
        350,
      );
      if (signal.aborted) return;
      target.classList.add('placed');
      animate(
        target,
        [
          { opacity: 0, transform: 'translateY(8px)' },
          { opacity: 1, transform: 'none' },
        ],
        240,
      );
    }
    if (!signal.aborted) await animate(node, [{ transform: last }, { transform: home }], 520);
    finish();
  }
  notes.classList.add('writing');
  frame = requestAnimationFrame(() => present().catch(finish));
}
window.addEventListener('pagehide', endPresentation);
