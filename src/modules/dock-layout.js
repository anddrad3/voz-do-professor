import { onScrollDirection } from './scroll-direction.js';

export function dockMode({ top, direction }, mobile, profile = false) {
  if (profile) return 'mini';
  if (top) return 'expanded';
  if (mobile) return direction === 'down' ? 'mini' : 'compact';
  return direction === 'down' ? 'compact' : 'expanded';
}

// The conversation and the suggestions have distinct states. Only an explicit
// action may fold a draft. No form content is copied into browser storage.
export function installDockLayout(root, abortVoice, profile = false) {
  const viewport = window.visualViewport;
  const mobile = matchMedia('(width < 1024px)');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const shell = root.querySelector('.dock-shell');
  const hints = root.querySelector('.dock-hints');
  const input = shell.querySelector('textarea[name=message]');
  const restore = root.querySelector('[data-restore]');
  const minimize = root.querySelector('[data-mini]');
  const hide = root.querySelector('[data-hide]');
  const status = root.querySelector('.agent-status');
  const vars = document.documentElement.style;
  const prompt = input.placeholder;
  const narrow = matchMedia('(max-width: 375px)');
  function fitPrompt() {
    input.placeholder = narrow.matches
      ? prompt.startsWith('Disciplina')
        ? 'Disciplina ou cidade…'
        : 'Pergunte à IA…'
      : prompt;
  }
  const controller = new AbortController();
  const { signal } = controller;
  narrow.addEventListener('change', fitPrompt, { signal });
  fitPrompt();
  let scroll, animation;
  // A rota reutiliza o aside, mas cria botões novos até ao concluir o login.
  delete root.dataset.mode;
  function setMode(mode) {
    const mini = mode === 'mini',
      expanded = mode === 'expanded';
    const before = root.dataset.mode;
    root.dataset.mode = mode;
    shell.inert = mini;
    hints.inert = !expanded;
    restore.hidden = !mini;
    minimize.hidden = !expanded || root.classList.contains('open');
    if (!expanded) root.classList.remove('open');
    if (before === mode || !before || reduced.matches) return;
    animation?.cancel();
    const el = mini ? restore : expanded ? hints : shell;
    animation = el.animate(
      [
        { opacity: 0.3, transform: mini ? 'scale(.8)' : 'translateY(5px)' },
        { opacity: 1, transform: 'none' },
      ],
      { duration: 220, easing: 'cubic-bezier(.22,.8,.32,1)' },
    );
    animation.onfinish = () => root.dispatchEvent(new Event('dock-settled'));
  }
  function expand() {
    root.classList.add('open');
    setMode('expanded');
  }
  function fold(requestMini = false) {
    abortVoice();
    root.classList.remove('open');
    status.textContent = '';
    setMode(profile || (requestMini && mobile.matches && !input.value) ? 'mini' : 'compact');
  }
  function automatic() {
    if (
      input.value ||
      shell.contains(document.activeElement) ||
      document.querySelector('#bigode[data-phase=held]') ||
      root.querySelector('[data-talk].listening,form[data-busy]')
    )
      return;
    const next = dockMode(scroll, mobile.matches, profile);
    if (root.dataset.mode !== next) setMode(next);
  }
  function outside(e) {
    if (e.target.closest?.('#bigode')) return;
    if (root.dataset.mode === 'expanded' && !e.composedPath().includes(root)) fold();
  }
  // A touch that starts scrolling is not a tap outside the assistant.
  document.addEventListener('click', outside, { signal });
  document.addEventListener(
    'focusin',
    (event) => {
      if (root.contains(event.relatedTarget)) outside(event);
    },
    { signal },
  );
  root.addEventListener(
    'keydown',
    (e) => {
      if (e.key === 'Escape' && root.dataset.mode === 'expanded') {
        e.preventDefault();
        if (document.activeElement !== input) input.focus({ preventScroll: true });
        fold();
        if (profile) restore.focus({ preventScroll: true });
      }
    },
    { signal },
  );
  minimize.onclick = () => fold(true);
  hide.onclick = () => {
    fold();
    if (profile) restore.focus({ preventScroll: true });
  };
  restore.onclick = () => {
    expand();
    input.focus({ preventScroll: true });
  };
  input.addEventListener('input', expand, { signal });
  input.addEventListener('click', expand, { signal });
  const unsubscribe = onScrollDirection(
    (next) => {
      scroll = next;
      automatic();
    },
    { continuous: true },
  );
  if (root.classList.contains('open') || input.value) expand();
  mobile.addEventListener('change', automatic, { signal });
  function viewportSize() {
    const height = viewport?.height || innerHeight;
    root.style.setProperty('--available', height + 'px');
    root.style.setProperty(
      '--keyboard',
      Math.max(0, innerHeight - height - (viewport?.offsetTop || 0)) + 'px',
    );
  }
  function measure() {
    if (!root.isConnected) return;
    // Folded chips stay measurable. Keep the same reading space even when
    // the assistant becomes a floating button, avoiding scroll feedback loops.
    const full = shell.offsetHeight + (root.dataset.mode === 'expanded' ? 0 : hints.offsetHeight);
    vars.setProperty('--ai-bar-h', Math.ceil(full) + 'px');
  }
  viewportSize();
  const observer = new ResizeObserver(measure);
  observer.observe(shell);
  observer.observe(hints);
  for (const name of ['resize', 'scroll'])
    viewport?.addEventListener(name, viewportSize, { signal, passive: true });
  window.addEventListener('resize', viewportSize, { signal, passive: true });
  function dispose() {
    controller.abort();
    animation?.cancel();
    unsubscribe();
    observer.disconnect();
    vars.removeProperty('--ai-bar-h');
  }
  window.addEventListener('voz-session-ended', dispose, { once: true, signal });
  return { expand, fold, dispose };
}
