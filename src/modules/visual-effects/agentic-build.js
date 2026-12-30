import { CursorSwarm } from './cursor-swarm.js';
let swarm, mutation, themeObserver;
const preferences = () => {
  try {
    const saved = JSON.parse(localStorage.getItem('voz-swarm-options') || '{}');
    if (JSON.stringify(saved?.names) === JSON.stringify(['Lia', 'Caio', 'Bia'])) delete saved.names;
    return saved && typeof saved === 'object' && !Array.isArray(saved) ? saved : {};
  } catch {
    return {};
  }
};
export function stopBuild() {
  mutation?.disconnect();
  themeObserver?.disconnect();
  swarm?.destroy();
  swarm = null;
}
export function startBuild(root, opening=false) {
  stopBuild();
  document.documentElement.classList.remove('cs-cloak');
  const saved = preferences();
  if (saved.disabled) return;
  try {
    swarm = new CursorSwarm({
      ...saved,
      ...(opening ? {mode:'first-screen', conceal:false, hud:false, respectReducedMotion:true} : {}),
      deconstruct: false,
      adaptiveSpeed: true,
      palette: document.documentElement.dataset.theme === 'light' ? 'portalLight' : 'portalDark',
      colors: [],
      root,
    }).init();
    themeObserver = new MutationObserver(() =>
      swarm?.setPalette(
        document.documentElement.dataset.theme === 'light' ? 'portalLight' : 'portalDark',
      ),
    );
    themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-theme'],
    });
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
  if (root) startBuild(root);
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
