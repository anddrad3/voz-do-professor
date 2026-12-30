import './visual-effects/effects.css';
import './visual-effects/cursor-swarm.css';
import { runGenie } from './visual-effects/genie.js';
let effects, pending, stopTimer, opened = false;
const loadEffects = () => import('./visual-effects/agentic-build.js').then(m => effects=m);
function stopBuild(){
  clearTimeout(stopTimer);
  cancelAnimationFrame(pending);
  pending=0;
  effects?.stopBuild();
}
import { installLiquidReveal } from './visual-effects/liquid-reveal.js';
export function leaveContent(root) {
  stopBuild();
  root.getAnimations().forEach((a) => a.cancel());
}
export function animateContent(root, direction = 1) {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduced) return null;
  const seen = 'voz-introducao-67';
  try { opened ||= localStorage.getItem(seen)==='1'; } catch {}
  if (opened) return runGenie(root,true,direction);
  const started = performance.now();
  const frame = pending = requestAnimationFrame(async () => {
    try {
      const mod = await loadEffects();
      const left = 2950 - (performance.now()-started);
      if (frame!==pending || !root.isConnected || left < 300 || document.hidden) return;
      opened=true;
      try { localStorage.setItem(seen,'1'); } catch {}
      mod.startBuild(root, true);
      stopTimer=setTimeout(stopBuild,left);
    } catch { /* conteúdo já disponível */ }
  });
  return null;
}
export function installMotion() {
  installLiquidReveal();
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      stopBuild();
      document
        .querySelector('#main')
        ?.getAnimations()
        .forEach((a) => a.cancel());
    }
  });
  document.addEventListener('click', (event) => {
    if (event.target.closest('[data-swarm-replay]')) {stopBuild(); void loadEffects().then(m=>m.replayBuild());}
  });
  document.addEventListener('change', (event) => {
    const key = event.target.dataset.swarmOption;
    if (key)
      void loadEffects().then(m=>m.configureBuild({
        [key]: event.target.type === 'checkbox' ? event.target.checked : event.target.value,
      }));
  });
  matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change', (event) => {
    if (!event.matches) return;
    stopBuild();
    document
      .querySelector('#main')
      ?.getAnimations()
      .forEach((a) => a.cancel());
  });
  const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  document.addEventListener('click', (event) => {
    const target = event.target.closest('button:not(:disabled), a.button, .chip, summary');
    if (!target || reduced()) return;
    target.animate(
      [{ transform: 'scale(1)' }, { transform: 'scale(.97)' }, { transform: 'scale(1)' }],
      { duration: 220, easing: 'ease-out' },
    );
  });
  document.addEventListener(
    'toggle',
    (event) => {
      if (event.target.tagName !== 'DETAILS' || !event.target.open || reduced()) return;
      event.target.animate(
        [
          { opacity: 0.5, transform: 'translateY(-3px)' },
          { opacity: 1, transform: 'translateY(0)' },
        ],
        { duration: 220, easing: 'ease-out' },
      );
    },
    true,
  );
}
