import './stage.css';
import { agentMascot } from './agent-mascot.js';
import { runway } from './runway.js';
import { onScrollDirection } from './scroll-direction.js';

const labels = {
  smile: 'Sorrir',
  watch: 'Ver as horas',
  thumbs: 'Aprovar',
  five: 'Toca aqui',
  walk: 'Passear',
  angry: 'Irritado',
  sad: 'Triste',
  sleep: 'Cochilar',
  think: 'Pensar',
  love: 'Encantado',
  e404: 'Perdido',
  dizzy: 'Tonto',
};
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
let actor;
export function react(anim) {
  if (actor && !reduced.matches && !actor.movement.busy()) actor.play(anim);
}

function createActor() {
  const node = document.createElement('div');
  node.id = 'bigode';
  node.dataset.cs = 'skip';
  node.innerHTML = `<button id="tap-bigode" type="button" title="Segure e arraste para lançar. Deslize de lado para girar." aria-label="Bigode · Mantenha pressionado ou use Enter para abrir bastidores" aria-describedby="bigode-help">${agentMascot()}</button><span id="bigode-help" class="sr">Segure e solte para lançar. Deslize de lado para girar. F ou Home vira o Bigode de frente.</span>`;
  const iframe = document.createElement('iframe');
  iframe.title = 'Mascote Voz do Professor';
  iframe.tabIndex = -1;
  iframe.setAttribute('aria-hidden', 'true');
  iframe.src = import.meta.env.BASE_URL + 'mascote.html?ui=0&bg=transparent';
  node.append(iframe);
  document.body.append(node);
  const controller = new AbortController(),
    { signal } = controller;
  const model = {
    ready: false,
    send(mascote, fields = {}) {
      if (model.ready) iframe.contentWindow?.postMessage({ mascote, ...fields }, location.origin);
    },
  };
  let pending = null,
    lookFrame = 0;
  function play(anim) {
    if (!model.ready) pending = anim;
    else model.send('play', { anim });
  }
  const movement = runway(
    node,
    model,
    (e) => {
      if (e.type === 'click' && !e.detail) location.hash = '#/bastidores';
      else {
        react('smile');
        node.onbigodetap?.();
      }
    },
    reduced,
    signal,
  );
  window.addEventListener(
    'message',
    (e) => {
      if (
        e.source !== iframe.contentWindow ||
        e.origin !== location.origin ||
        e.data?.mascote !== 'ready'
      )
        return;
      model.ready = true;
      node.classList.add('loaded');
      if (pending && !movement.busy()) play(pending);
      pending = null;
    },
    { signal },
  );
  window.addEventListener(
    'keydown',
    (e) => {
      if (
        e.altKey ||
        e.ctrlKey ||
        e.metaKey ||
        e.target.closest?.('input,textarea,select,[contenteditable],dialog') ||
        e.defaultPrevented
      )
        return;
      if (e.key === 'Home' || e.key.toLowerCase() === 'f') model.send('front');
    },
    { signal },
  );
  window.addEventListener(
    'pointermove',
    (e) => {
      if (
        lookFrame ||
        reduced.matches ||
        !model.ready ||
        movement.busy() ||
        e.pointerType !== 'mouse'
      )
        return;
      lookFrame = requestAnimationFrame(() => {
        lookFrame = 0;
        const r = node.getBoundingClientRect();
        model.send('look', {
          x: e.clientX - r.left - r.width / 2,
          y: e.clientY - r.top - r.height / 2,
        });
      });
    },
    { signal, passive: true },
  );
  document.documentElement.addEventListener('mouseleave', () => model.send('look'), { signal });
  const unsubscribe = onScrollDirection(movement.sync);
  const monitor = new MutationObserver(() => {
    if (document.getElementById('companion')) return;
    monitor.disconnect();
    unsubscribe();
    controller.abort();
    cancelAnimationFrame(lookFrame);
    node.remove();
    actor = null;
  });
  monitor.observe(document.body, { childList: true });
  return { node, model, play, movement };
}

const hints = {
  estatisticas: [
    'O primeiro número conta só o que aparece em Direitos e Notícias.',
    'Use a análise avançada para comparar períodos e filtrar por estado.',
    'Uma pessoa pode abrir várias páginas. Visualizações não são visitantes únicos.',
    'O PDF acompanha os filtros que você escolher.',
  ],
  transparencia: [
    'Quer saber de onde vêm os dados? Consulte as fontes de cada seção.',
    'Em Estatísticas para Nerds você encontra as mudanças de cada versão.',
    'O guia de uso em PDF também está aqui. Você pode ler depois, sem internet.',
  ],
};
let lastInvite = 0,
  invitation = 0,
  contextualTurns = 0,
  timer,
  dismissTip;
const nextHint = new Map();

function invite(root, page, requested = false) {
  const lines = hints[page];
  if (lastInvite || (requested && !lines)) return;
  try { if(sessionStorage.getItem('voz-tip-once')){lastInvite=1;return} } catch {}
  if (requested) dismissTip?.();
  if (
    !actor ||
    document.hidden ||
    actor.movement.busy() ||
    root.classList.contains('open') ||
    ['blocked'].includes(root.dataset.mode) ||
    document.querySelector('dialog[open],.bigode-tip') ||
    document.documentElement.classList.contains('header-away') ||
    document.activeElement?.matches('input,textarea,select,[contenteditable]') ||
    (!requested && Date.now() - lastInvite < 36000)
  )
    return;
  const tip = document.createElement('span');
  tip.className = 'bigode-tip';
  tip.setAttribute('aria-hidden', 'true');
  const greeting =
    root.dataset.mode === 'menu'
      ? matchMedia('(pointer: fine)').matches
        ? 'Clique para conversar ou me arraste e solte!'
        : 'Toque para conversar ou me arraste e solte!'
      : 'Arraste e solte para me lançar. Segure para brincar!';
  const tips = [
    greeting,
    'Me jogue para o alto e tente me pegar no ar!',
    'Arraste e solte de lado para me ver girar!',
  ];
  const i = nextHint.get(page) || 0;
  if (lines && (requested || ++contextualTurns % 3 !== 0)) {
    tip.textContent = lines[i % lines.length];
    nextHint.set(page, i + 1);
  } else {
    tip.textContent = tips[invitation++ % tips.length];
  }
  actor.node.append(tip);
  const rect=tip.getBoundingClientRect();
  if(rect.left<0||rect.right>innerWidth||rect.top<0||[...document.querySelectorAll('main :is(a,p,button,input,h1,h2,h3,h4,span,small,summary,li,label,img,video,textarea,canvas),.dock-hints button,.ask-line button')].some(el=>{
    const r=el.getBoundingClientRect();
    return r.width&&r.height&&r.top<rect.bottom&&r.bottom>rect.top&&r.left<rect.right&&r.right>rect.left;
  })){tip.remove();return}
  lastInvite=Date.now();
  try{sessionStorage.setItem('voz-tip-once','1')}catch{}
  react(Math.random() < 0.5 ? 'five' : 'smile');
  const abort = new AbortController();
  const dismiss = () => {
    if (dismissTip === dismiss) dismissTip = null;
    tip.remove();
    abort.abort();
  };
  dismissTip = dismiss;
  for (const name of ['pointerdown', 'keydown', 'scroll', 'hashchange', 'resize'])
    window.addEventListener(name, dismiss, { once: true, passive: true, signal: abort.signal });
  const resize = new ResizeObserver(()=>{
    const pos=tip.getBoundingClientRect();
    if (Math.abs(pos.x-rect.x)>8 || Math.abs(pos.y-rect.y)>8) dismiss();
  });
  resize.observe(document.querySelector('main'));
  abort.signal.addEventListener('abort',()=>resize.disconnect(),{once:true});
  setTimeout(dismiss, 6800);
}

export function stage(root, main, page) {
  clearInterval(timer);
  dismissTip?.();
  actor ??= createActor();
  const button = actor.node.querySelector('#tap-bigode');
  button.onpointerenter = (e) => {
    if (e.pointerType === 'mouse' && hints[page] && !actor.node.querySelector('.bigode-tip'))
      invite(root, page, true);
  };
  button.onfocus = () => {
    if (button.matches(':focus-visible')) invite(root, page, true);
  };
  actor.node.onbigodetap = () => invite(root, page, true);
  const lab = main.querySelector('#model-slot');
  root.classList.toggle('has-stage', !!lab);
  actor.movement.attach(root, lab);
  if (lab) {
    actor.model.send('front');
    const buttons = main.querySelector('#plays');
    buttons.replaceChildren();
    for (const [anim, label] of Object.entries(labels)) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'chip';
      b.textContent = label;
      b.onclick = () => {
        actor.model.send('gesture');
        actor.play(anim);
      };
      buttons.append(b);
    }
    const status = document.createElement('p');
    status.setAttribute('role', 'status');
    buttons.append(status);
    setTimeout(() => {
      if (status.isConnected && !actor?.model.ready)
        status.textContent =
          'O personagem 3D requer WebGL 2. Confira a aceleração gráfica do navegador.';
    }, 8500);
  } else if (main.querySelector('.lost')) react('e404');
  else if (page !== 'perfil') {
    // A posição da barra só estabiliza após o cálculo do layout e da fonte.
    const activeActor=actor.node;
    setTimeout(()=>{
      if (root.isConnected && actor?.node===activeActor && !root.classList.contains('open'))
        invite(root,page,!!hints[page]);
    },550);
    timer = setInterval(() => {
      if (!root.isConnected || lastInvite) clearInterval(timer);
      else invite(root, page);
    }, 6000);
  }
}
