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
export function introduce(main, page, actor) {
  if (
    !['estatisticas', 'transparencia'].includes(page) ||
    !actor ||
    actor.node.hidden ||
    main.querySelector('.tour-controls')
  )
    return;
  const node = actor.node;
  const card = document.createElement('aside');
  card.className = 'tour-controls';
  card.dataset.cs = 'skip';
  card.innerHTML =
    '<button type="button" class="chip" data-tour>' +
    icon('play') +
    'Ouvir o Bigode</button>' +
    (enabled('audio') ? '<button class="chip" type="button" data-action="speed">1×</button>' : '');
  const first = main.querySelector('h1');
  if (first) first.after(card);
  else main.prepend(card);
  const b = card.firstElementChild;
  const selectors =
    page === 'estatisticas'
      ? '.impact-cover>div:first-child,.impact-read>div:first-child,.impact-themes h2,.impact-themes li,.impact-social,.impact h3'
      : '.card h2,.card p,.thread h2,.thread p';
  const parts = [
    page === 'estatisticas'
      ? 'Vamos conhecer os números do Voz do Professor.'
      : 'Conheça o Voz do Professor, suas fontes e compromissos.',
    ...[...main.querySelectorAll(selectors)]
      .map((el) =>
        Array.from(el.childNodes, (c) => c.textContent.trim())
          .filter(Boolean)
          .join('. ')
          .replace(/\s+/g, ' '),
      )
      .filter(Boolean),
  ].flatMap(chunks);
  let motion, timer;
  function finish(failed) {
    clearInterval(timer);
    b.innerHTML = icon('play') + (failed ? 'Toque para ouvir' : 'Ouvir o Bigode');
    refreshIcons();
  }
  function play() {
    if (current?.button === b) {
      stop();
      return;
    }
    if (!window.speechSynthesis) return;
    b.innerHTML = icon('square') + 'Parar apresentação';
    refreshIcons();
    let step = 0;
    const actions = ['five', 'think', 'thumbs', 'smile', 'watch', 'love'];
    const gesture = () => {
      if (!actor.movement.busy() && !reduced()) actor.play(actions[step++ % actions.length]);
    };
    gesture();
    timer = setInterval(gesture, 5200);
    read(parts, finish, b);
  }
  b.onclick = play;
  card.hidden = !enabled('audio') || !window.speechSynthesis;
  syncSpeed();
  if (!reduced()) {
    const r = node.getBoundingClientRect();
    const scale = Math.min(
      4,
      (innerWidth * 0.55) / Math.max(r.width, 1),
      (innerHeight * 0.45) / Math.max(r.height, 1),
    );
    const center =
      'translate3d(' + (innerWidth - r.width) / 2 + 'px,' + (innerHeight - r.height) / 2 + 'px,0) ';
    motion = node.animate(
      [
        { transform: center + 'scale(' + scale * 0.8 + ')', opacity: 0 },
        { offset: 0.15, transform: center + 'scale(' + scale + ')', opacity: 1 },
        { offset: 0.49, transform: center + 'scale(' + scale + ')' },
        { transform: node.style.transform, opacity: 1 },
      ],
      { duration: 2350, easing: 'ease-in-out' },
    );
    if (!card.hidden) play();
  }
  const cancel = () => motion?.cancel();
  const escape = (e) => {
    if (e.key === 'Escape') {
      cancel();
      stop();
    }
  };
  window.addEventListener('keydown', escape);
  window.addEventListener('pointerdown', cancel, { once: true });
  window.addEventListener('scroll', cancel, { once: true });
  stopIntro = () => {
    clearInterval(timer);
    cancel();
    window.removeEventListener('keydown', escape);
    window.removeEventListener('pointerdown', cancel);
    window.removeEventListener('scroll', cancel);
  };
}
window.addEventListener('pagehide', endPresentation);
