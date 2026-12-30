import { icon, refreshIcons } from '../ui.js';
import { state, enabled } from '../api.js';
let current = null,
  rate = 1;

function stop() {
  const job = current;
  current = null;
  if (job) {
    window.speechSynthesis?.cancel();
    job.finish();
  }
}
if(typeof window!=='undefined')window.addEventListener('voz-story-audio',stop);
function read(parts, finish, button) {
  window.dispatchEvent(new Event('voz-general-audio'));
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
  stop();
}
