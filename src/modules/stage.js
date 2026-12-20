import { agentMascot } from './agent-mascot.js';
import { runway } from './runway.js';
let movement;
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
const reduced = matchMedia('(prefers-reduced-motion:reduce)');
let model,
  node,
  taps = [],
  timer,
  last = 0,
  count = 0;
function wake() {
  last = Date.now();
  count = 0;
}
export function react(action) {
  wake();
  if (!reduced.matches) model?.play(action);
  const face = node?.querySelector('.agent-mascot');
  if (face)
    face.dataset.state =
      action === 'think' ? 'thinking' : action === 'sad' ? 'difficulty' : 'found';
}
function idle() {
  if (
    document.hidden ||
    !node?.isConnected ||
    movement?.busy() ||
    !model ||
    reduced.matches ||
    !node.closest('#runway') ||
    Date.now() - last < 9000
  )
    return;
  last = Date.now();
  if (++count % 3 === 0) {
    model.front();
    model.play('watch');
    return;
  }
  const a = movement.destination();
  const delta = node.offsetLeft - a;
  node.style.left = a + 'px';
  model.play('smile');
  node.animate(
    Array.from({ length: 41 }, (_, i) => ({
      transform: `translate(${(1 - i / 40) * delta}px,${-17 * Math.abs(Math.sin((i * Math.PI) / 10))}px) rotate(${6 * Math.sin((i * Math.PI) / 5)}deg)`,
    })),
    { duration: 2400, easing: 'ease-in-out' },
  );
}
export function stage(root, main, page) {
  if (!node) {
    node = document.createElement('div');
    node.id = 'bigode';
    node.innerHTML = `<button type="button" aria-label="Bigode, mascote do portal" id="tap-bigode">${agentMascot()}<canvas id="stage"></canvas></button><div id="clock" aria-hidden="true"></div><button id="front" type="button" title="Voltar à posição inicial" aria-label="Virar de frente"><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2"><path d="M3 11a9 9 0 1 1 2 7M3 4v7h7"/></svg>Centralizar</button>`;
    const tap = node.querySelector('#tap-bigode');
    tap.title =
      'Deslize de lado para girar, segure para lançar ou dê dois toques para abrir os bastidores';
    tap.setAttribute('aria-label', 'Bigode · Abrir bastidores com dois toques ou Enter');
    movement = runway(
      node,
      (e) => {
        const now = Date.now();
        if ((!e.detail && !e.pointerType) || now - taps[0] < 450) {
          taps = [];
          location.hash = '#/bastidores';
        } else {
          taps = [now];
          react('smile');
        }
      },
      reduced,
      () => model,
      react,
    );
    for (const e of ['keydown', 'pointerdown', 'scroll', 'pointermove'])
      window.addEventListener(e, wake, { passive: true });
    timer = setInterval(idle, 1400);
  }
  const lab = main.querySelector('#model-slot');
  wake();
  node.getAnimations().forEach((a) => a.cancel());
  node.style.left = '0px';
  (lab || root.querySelector('#runway')).append(node);
  movement.attach(lab ? null : node.parentElement);
  if (lab) {
    model?.front();
    const buttons = main.querySelector('#plays');
    buttons.replaceChildren();
    for (const [id, label] of Object.entries(labels)) {
      const b = document.createElement('button');
      b.className = 'chip';
      b.textContent = label;
      b.onclick = () => {
        if (model) model.play(id);
        else buttons.querySelector('p').textContent = 'A versão interativa requer WebGL 2.';
      };
      buttons.append(b);
    }
    buttons.append(document.createElement('p'));
  }
  if (!node.dataset.started && (!reduced.matches || lab)) {
    node.dataset.started = 'true';
    import('./model3d.js')
      .then((m) => m.mountModel(node, movement.PH))
      .then((m) => {
        model = m;
        node.classList.add('loaded');
        react(main.querySelector('.lost') ? 'e404' : 'smile');
      })
      .catch(() => {
        node.classList.add('flat');
        if (lab) main.querySelector('#plays p').textContent = 'WebGL indisponível neste navegador.';
      });
  } else if (main.querySelector('.lost')) react('e404');
}
