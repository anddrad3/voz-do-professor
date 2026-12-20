import { state } from '../api.js';
import { onScrollDirection } from './scroll-direction.js';

const otherTitles = {
  busca: 'Busca',
  termos: 'Termos e Condições',
  alertas: 'Meus alertas',
  detalhe: 'Publicação',
  bastidores: 'O palco do Bigode',
};
export function routeTitle(area, nav, main) {
  const label =
    nav.find(([key]) => key === area)?.[1] || otherTitles[area] || 'Página não encontrada';
  const detail =
    area === 'trabalhos'
      ? main?.querySelector('.work-tabs [aria-current]')?.textContent
      : area === 'detalhe'
        ? main?.querySelector('h1')?.textContent
        : '';
  return [...new Set([detail?.trim(), label, 'Voz do Professor'].filter(Boolean))].join(' · ');
}

export function installHeader(theme) {
  const header = document.querySelector('.header');
  const button = document.querySelector('#account-menu-button');
  const popover = document.querySelector('#account-popover');
  const account = header.querySelector('#account-link');
  const room = popover.querySelector('.menu-room');
  const compactScreen = window.matchMedia('(width < 1024px)');
  const root = document.documentElement;
  popover.querySelector('[data-instagram]').href = header.querySelector('.header-instagram').href;
  function close() {
    if (!popover.open) return;
    popover.close();
    button.setAttribute('aria-expanded', 'false');
    button.focus({ preventScroll: true });
  }
  function sync() {
    const user = state.memberUser;
    room.hidden = account.hidden;
    room.querySelector('small').textContent = user
      ? state.profile?.name || user.username
      : 'Entre ou crie sua conta';
    room.querySelector('a').textContent = user ? 'Minha conta' : 'Entrar';
    const portrait = account.querySelector('img,svg,i');
    room
      .querySelector('.menu-avatar')
      .replaceChildren(...(portrait ? [portrait.cloneNode(true)] : []));
    popover.querySelector('.menu-appearance').hidden = header.querySelector('#theme-toggle').hidden;
    popover
      .querySelectorAll('[data-choice]')
      .forEach((el) =>
        el.setAttribute('aria-checked', String(el.dataset.choice === root.dataset.theme)),
      );
  }
  const items = () =>
    Array.from(popover.querySelectorAll('a, button')).filter((el) => el.getClientRects().length);
  function open() {
    sync();
    button.setAttribute('aria-expanded', 'true');
    popover.style.setProperty(
      '--menu-left',
      Math.max(8, button.getBoundingClientRect().left - 3) + 'px',
    );
    popover.showModal();
    items()[0]?.focus({ preventScroll: true });
  }
  button.addEventListener('click', open);
  button.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      open();
    }
  });
  popover.addEventListener('cancel', (event) => {
    event.preventDefault();
    close();
  });
  popover.addEventListener('click', (event) => {
    const target = event.target.closest('a,button');
    if (target) {
      if (target.dataset.choice) theme(target.dataset.choice);
      close();
    } else if (event.target === popover) {
      const box = popover.getBoundingClientRect();
      if (
        event.clientX < box.left ||
        event.clientX >= box.right ||
        event.clientY < box.top ||
        event.clientY >= box.bottom
      )
        close();
    }
  });
  popover.addEventListener('keydown', (event) => {
    const options = items(),
      i = options.indexOf(document.activeElement);
    const next = {
      Tab: event.shiftKey ? i - 1 : i + 1,
      ArrowLeft: i - 1,
      ArrowUp: i - 1,
      ArrowDown: i + 1,
      ArrowRight: i + 1,
      Home: 0,
      End: options.length - 1,
    }[event.key];
    if (typeof next === 'number') {
      event.preventDefault();
      options[(next + options.length) % options.length]?.focus();
    }
    if (event.key === ' ' && event.target.matches('a')) {
      event.preventDefault();
      event.target.click();
    }
  });
  window.addEventListener('hashchange', close);
  window.addEventListener('voz-session-ended', close);
  window.addEventListener('classroom-loaded', () => {
    if (popover.open) sync();
  });
  let last;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const rail = header.querySelector('.menu-control');
  let transition;

  function update(scroll) {
    last = scroll;
    const compact = !scroll.top && (!compactScreen.matches || scroll.direction === 'down');
    if (!compact) close();
    if (root.classList.contains('header-compact') === compact) return;
    const focus = document.activeElement;
    const from = rail.getBoundingClientRect().top;
    transition?.cancel();

    if (
      compactScreen.matches &&
      compact &&
      focus.matches('.brand,#theme-toggle,#account-link,.header-instagram')
    )
      focus.blur();
    root.classList.toggle('header-compact', compact);
    if (!reduce.matches && rail.offsetHeight) {
      const dy = from - rail.getBoundingClientRect().top;
      transition = rail.animate(
        [
          { transform: `translateY(${dy}px)`, opacity: 0.6 },
          { transform: 'translateY(0)', opacity: 1 },
        ],
        { duration: 220, easing: 'cubic-bezier(.22,.85,.36,1)' },
      );
    }
    if (!compact && focus === button && focus.matches(':focus-visible'))
      header.querySelector('.brand').focus({ preventScroll: true });
  }
  onScrollDirection(update);
  compactScreen.addEventListener('change', () => {
    close();
    update(last);
  });
}
