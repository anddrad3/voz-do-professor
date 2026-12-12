import './visual-effects/effects.css';
import './visual-effects/cursor-swarm.css';
import { runGenie } from './visual-effects/genie.js';
import {
  startBuild,
  stopBuild,
  replayBuild,
  configureBuild,
} from './visual-effects/agentic-build.js';
import { installLiquidReveal } from './visual-effects/liquid-reveal.js';
export function leaveContent(root) {
  stopBuild();
  root.getAnimations().forEach((a) => a.cancel());
}
export function animateContent(root, direction = 1) {
  // Rendering/data loading never await the decoration. Let the normal Genie
  // finish before moving agents so their geometry matches the settled page.
  const build = startBuild(root);
  const animation = runGenie(root, true, direction);
  if (build && animation) {
    build.pause();
    animation.finished.then(() => build.resume()).catch(() => {});
  }
  return animation;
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
    if (event.target.closest('[data-swarm-replay]')) replayBuild();
  });
  document.addEventListener('change', (event) => {
    const key = event.target.dataset.swarmOption;
    if (key)
      configureBuild({
        [key]: event.target.type === 'checkbox' ? event.target.checked : event.target.value,
      });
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
