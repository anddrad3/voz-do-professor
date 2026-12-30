export function dockMode({ hasRail, profile, menu, hints }) {
  if (profile) return 'blocked';
  if (hasRail && menu) return 'menu';
  return hints ? 'expanded' : 'compact';
}

export function installDockLayout(root, abortVoice, profile = false, keepChat = false) {
  const viewport = window.visualViewport;
  const narrow = matchMedia('(width < 470px)');
  const shell = root.querySelector('.dock-shell');
  const hints = root.querySelector('.dock-hints');
  const input = shell.querySelector('textarea[name=message]');
  const seat = document.querySelector('#bigode-seat');
  const hasRail = !seat.closest('.menu-control').hidden;
  const toggle = root.querySelector('[data-mini]');
  const back = root.querySelector('[data-sections]');
  const hide = root.querySelector('[data-hide]');
  const vars = document.documentElement.style;
  const prompt = input.placeholder;
  const controller = new AbortController();
  const { signal } = controller;
  const mobile = matchMedia('(width < 1024px)');
  let menu = !keepChat && !root.classList.contains('open');
  let showHints = true;
  const actor = () => document.querySelector('#tap-bigode');

  const body=root.querySelector('.dock-body');
  let scrollTimer, sizing=0;
  function collapse(value) {
    root.classList.toggle('reading',value);
    if(!shell.inert || !value) shell.inert=value || ['menu','blocked'].includes(root.dataset.mode);
  }
  function resizeChat(){
    if(!root.isConnected || shell.inert)return;
    input.style.height='auto';
    const height=Math.max(44,input.scrollHeight+2);
    input.style.height=height+'px';
    const total=height+Math.max(0,...[...body.children].map(el=>el.offsetTop+el.offsetHeight-body.offsetTop))+122;
    root.classList.toggle('conversation-page',root.classList.contains('open') && total>(viewport?.height||innerHeight)*.8);
    measure();
    root.dispatchEvent(new Event('dock-settled'));
  }
  function scheduleSize(){
    cancelAnimationFrame(sizing);
    sizing=requestAnimationFrame(resizeChat);
  }
  root.addEventListener('bigode-open',()=>{
    clearTimeout(scrollTimer);
    collapse(false);
    if(!profile) {menu=false;showHints=true;update()}
  },{signal});
  function reading(){
    if(profile||root.dataset.mode==='menu'||root.classList.contains('has-stage')||root.matches(':focus-within')&&document.activeElement?.matches('textarea,input,select'))return;
    clearTimeout(scrollTimer);
    if(root.classList.contains('open'))fold();
    collapse(true);
    scrollTimer=setTimeout(()=>{
      if(scrollY<=4||scrollY+innerHeight>=document.documentElement.scrollHeight-8){
        collapse(false);
        update();
      }
    },190);
  }
  window.addEventListener('scroll',reading,{signal,passive:true});
  function update() {
    root.classList.remove('reading');
    scheduleSize();
    const mode = dockMode({ hasRail, profile, menu: mobile.matches && menu, hints: showHints });
    const hidden = mode === 'menu' || mode === 'blocked';
    root.dataset.mode = mode;
    shell.inert = hidden;
    hints.inert = hidden || !showHints;
    seat.hidden = mode !== 'menu';
    back.hidden = hidden || !hasRail || !mobile.matches;
    back.setAttribute('aria-label', 'Fechar chat e voltar às seções');
    toggle.setAttribute('aria-expanded', String(showHints));
    const label = showHints ? 'Recolher sugestões' : 'Mostrar sugestões';
    toggle.setAttribute('aria-label', label);
    toggle.title = label;
    input.placeholder = narrow.matches
      ? prompt.startsWith('Disciplina')
        ? 'Disciplina ou cidade…'
        : 'Pergunte à IA…'
      : prompt;
    root.dispatchEvent(new Event('dock-settled'));
    measure();
  }
  function expand() {
    if (profile) return;
    menu = false;
    root.classList.add('open');
    update();
  }
  function fold() {
    abortVoice();
    root.classList.remove('open','conversation-page');
    update();
  }
  function showSections() {
    menu = true;
    fold();
    const target = root.classList.contains('has-stage') ? seat : actor();
    target?.focus({ preventScroll: true });
  }
  seat.onclick = () => {
    if (profile || !hasRail) return;
    const keyboard = seat.matches(':focus-visible') || actor()?.matches(':focus-visible');
    menu = false;
    update();
    if (input.value) expand();
    if (keyboard) input.focus({ preventScroll: true });
  };
  toggle.onclick = () => {
    showHints = !showHints;
    update();
  };
  back.onclick = showSections;
  hide.onclick = () => {
    fold();
    toggle.focus({ preventScroll: true });
  };
  function outside(e) {
    if (
      e.target.closest?.('#bigode, #bigode-seat, [data-work-choice]') ||
      e.composedPath().includes(root)
    )
      return;
    if (root.classList.contains('open')) fold();
  }
  document.addEventListener('click', outside, { signal });
  root.addEventListener(
    'keydown',
    (e) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      if (root.classList.contains('open')) {
        fold();
        toggle.focus({ preventScroll: true });
      } else if (hasRail) showSections();
    },
    { signal },
  );
  input.addEventListener('input', expand, { signal });
  input.addEventListener('click', expand, { signal });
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
    const h = ['blocked','menu'].includes(root.dataset.mode) ? (hasRail ? 76 : 0)
      : root.classList.contains('conversation-page') ? 120 : shell.offsetHeight;
    vars.setProperty('--ai-bar-h', Math.ceil(h) + 'px');
  }
  update();
  viewportSize();
  const observer = new ResizeObserver(measure);
  observer.observe(shell);
  shell.querySelector('form').addEventListener('scroll',()=>root.dispatchEvent(new Event('dock-settled')),{signal,passive:true});
  const contentObserver=new MutationObserver(scheduleSize);
  contentObserver.observe(body,{childList:true,subtree:true,characterData:true,attributes:true,attributeFilter:['hidden','open']});
  input.addEventListener('input',scheduleSize,{signal});
  window.addEventListener('resize',scheduleSize,{signal});
  viewport?.addEventListener('resize',scheduleSize,{signal});
  for (const name of ['resize', 'scroll'])
    viewport?.addEventListener(name, viewportSize, { signal, passive: true });
  window.addEventListener('resize', viewportSize, { signal, passive: true });
  mobile.addEventListener(
    'change',
    () => {
      menu = !root.classList.contains('open');
      update();
    },
    { signal },
  );
  narrow.addEventListener('change', update, { signal, passive: true });
  function dispose() {
    root.classList.remove('reading','conversation-page');
    controller.abort();
    observer.disconnect();
    contentObserver.disconnect();
    clearTimeout(scrollTimer);
    cancelAnimationFrame(sizing);
    seat.onclick = null;
    seat.hidden = true;
    vars.removeProperty('--ai-bar-h');
  }
  window.addEventListener('voz-session-ended', dispose, { once: true, signal });
  return { expand, fold, dispose };
}
