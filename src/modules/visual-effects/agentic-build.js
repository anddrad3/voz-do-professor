import { CursorSwarm } from './cursor-swarm.js';
let swarm, mutation;
const preferences = () => {
  try {
    const saved = JSON.parse(localStorage.getItem('voz-swarm-options') || '{}');
    return saved && typeof saved === 'object' && !Array.isArray(saved) ? saved : {};
  } catch {
    return {};
  }
};
export function stopBuild() {
  mutation?.disconnect();
  swarm?.destroy();
  swarm = null;
}
export function startBuild(root, { replay = false } = {}) {
  stopBuild();
  document.documentElement.classList.remove('cs-cloak');
  const saved = preferences();
  if (saved.disabled) return;
  try {
    swarm = new CursorSwarm({
      deconstruct: true,
      ...saved,
      root,
      conceal: replay,
      ...(!replay ? { targets: '.card,.page-head h1,.record-reveal > img' } : {}),
      speed: replay ? saved.speed || 1 : 3,
    }).init();
    mutation = new MutationObserver((records) => {
      if (records.some((r) => [...r.addedNodes].some((n) => n.nodeType === 1))) swarm?.refresh();
    });
    mutation.observe(root, { childList: true, subtree: true });
    return swarm;
  } catch {
    stopBuild();
  }
}
export function replayBuild() {
  const root = document.querySelector('#main');
  if (root) startBuild(root, { replay: true });
}
export function configureBuild(patch) {
  const options = { ...preferences(), ...patch };
  try {
    localStorage.setItem('voz-swarm-options', JSON.stringify(options));
  } catch {}
  replayBuild();
}
export function swarmPreferences() {
  return preferences();
}
export { CursorSwarm };
