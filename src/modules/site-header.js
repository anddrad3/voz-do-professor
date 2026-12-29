import { state } from '../api.js';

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
  const mobile = matchMedia('(width < 1024px)');
  let opener = button;
  account.addEventListener('click', (e) => {
    if (!mobile.matches || e.ctrlKey || e.metaKey) return;
    e.preventDefault();
    open(e);
  });
  const room = popover.querySelector('.menu-room');
  const root = document.documentElement;
  popover.querySelector('[data-instagram]').href = header.querySelector('.header-instagram').href;
  function close() {
    if (!popover.open) return;
    popover.close();
    account.setAttribute('aria-expanded', 'false');
    button.setAttribute('aria-expanded', 'false');
    opener.focus({ preventScroll: true });
  }
  function sync() {
    const user = state.memberUser;
    room.querySelector('[data-register]').hidden = !!user;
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
  function open(event) {
    opener = event?.currentTarget === account ? account : button;
    sync();
    button.setAttribute('aria-expanded', 'true');
    popover.style.setProperty(
      '--menu-left',
      Math.max(8, Math.min(innerWidth - 330, opener.getBoundingClientRect().left - 3)) + 'px',
    );
    if (opener === account) account.setAttribute('aria-expanded', 'true');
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
  const top = document.querySelector('#go-top');
  top.onclick = () =>
    window.scrollTo({
      top: 0,
      behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
    });
  const rail = document.querySelector('#navigation');
  function resetRail() {
    for (const a of rail.children) a.style.removeProperty('--magnify');
  }
  rail.addEventListener('pointermove', (e) => {
    if (
      mobile.matches ||
      e.pointerType !== 'mouse' ||
      matchMedia('(prefers-reduced-motion: reduce)').matches
    )
      return;
    const factors = Array.from(rail.children, (a) => {
      const r = a.getBoundingClientRect();
      const d = Math.abs(e.clientY - r.top - r.height / 2);
      return 1 + 0.4 * Math.exp(-(d * d) / 3100);
    });
    factors.forEach((f, i) => rail.children[i].style.setProperty('--magnify', f.toFixed(3)));
  });
  rail.addEventListener('pointerleave', resetRail);
  mobile.addEventListener('change', resetRail);
  let timer;
  function reveal() {
    clearTimeout(timer);
    root.classList.remove('header-away');
  }
  header.addEventListener('focusin', reveal);
  header.addEventListener('pointerdown', reveal);
  window.addEventListener('hashchange', reveal);
  window.addEventListener(
    'scroll',
    () => {
      top.hidden = scrollY < Math.max(350, innerHeight * 0.65);
      if (scrollY <= 2 || header.querySelector('.searching, :focus-visible')) {
        reveal();
        return;
      }
      root.classList.add('header-away');
      clearTimeout(timer);
      timer = setTimeout(reveal, 200);
    },
    { passive: true },
  );
}
