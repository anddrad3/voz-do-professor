import { h } from '../ui.js';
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
  const room = popover.querySelector('.menu-room');
  const root = document.documentElement;
  const guest = room.innerHTML;
  let menuTimer, restoring = false;
  const items = () => [...room.querySelectorAll('a,button')];
  function close(restore = false) {
    clearTimeout(menuTimer);
    if (!popover.open) return;
    popover.close();
    account.setAttribute('aria-expanded','false');
    button.setAttribute('aria-expanded','false');
    if (restore) {
      restoring=true;
      opener.focus({preventScroll:true});
      restoring=false;
    }
    room.innerHTML=guest;
  }
  function sync() {
    const user=state.memberUser;
    room.hidden=account.hidden;
    if(!user){room.innerHTML=guest;return}
    room.innerHTML=`<div class="account-bio"><span></span><strong>${h(state.profile?.name||user.username)}</strong></div>
      <a role="menuitem" href="#/perfil">Minha Sala de Aula</a>
      <a role="menuitem" href="#/termos">Termos e Condições</a>
      <button type="button" role="menuitem" data-member-action="logout">Sair da conta</button>`;
    if(account.firstElementChild)room.querySelector('.account-bio span').append(account.firstElementChild.cloneNode(true));
  }
  function open(el,focus=false) {
    clearTimeout(menuTimer);
    if(restoring)return;
    opener=el;
    if(!popover.open){
      sync();
      opener.setAttribute('aria-expanded','true');
      popover.style.setProperty('--menu-left',Math.max(10,Math.min(innerWidth-238,opener.getBoundingClientRect().right-224))+'px');
      popover.style.top=header.getBoundingClientRect().bottom+6+'px';
      // Non-modal hover must not take keyboard focus from the current page.
      popover.setAttribute('open','');
    }
    if(focus)items()[0]?.focus({preventScroll:true});
  }
  const later=()=>{clearTimeout(menuTimer);menuTimer=setTimeout(()=>{
    if(!popover.matches(':hover,:focus-within')&&!opener.matches(':hover,:focus'))close();
  },260)};
  for(const el of [account,button]){
    el.addEventListener('click',e=>{
      if(e.ctrlKey||e.metaKey)return;
      e.preventDefault();
      if(popover.open&&e.detail&&e.pointerType==='touch')close();
      else open(el,!e.detail);
    });
    el.addEventListener('keydown',e=>{if(e.key==='ArrowDown'||e.key===' '||(popover.open&&e.key==='Tab'&&!e.shiftKey)){e.preventDefault();open(el,true)}});
  }
  account.addEventListener('pointerenter',e=>{if(state.memberUser&&e.pointerType==='mouse') open(account)});
  account.addEventListener('focus',()=>{if(state.memberUser&&account.matches(':focus-visible'))open(account)});
  for(const el of [account,popover]){
    el.addEventListener('pointerleave',later);
    el.addEventListener('pointerenter',()=>clearTimeout(menuTimer));
  }
  document.addEventListener('pointerdown',e=>{if(!e.target.closest('#account-popover,#account-link,#account-menu-button'))close()});
  document.addEventListener('focusin',e=>{if(!e.target.closest('#account-popover,#account-link,#account-menu-button'))close()});
  document.addEventListener('keydown',e=>{if(popover.open&&e.key==='Escape'){e.preventDefault();close(true)}});
  popover.addEventListener('click',e=>{if(e.target.closest('a,button'))setTimeout(()=>close(),0)});
  popover.addEventListener('keydown',event=>{
    const options=items(),i=options.indexOf(document.activeElement);
    const next={ArrowDown:i+1,ArrowUp:i-1,Home:0,End:options.length-1}[event.key];
    if(typeof next==='number'){event.preventDefault();options[(next+options.length)%options.length]?.focus()}
    if(event.key===' '&&event.target.matches('a')){event.preventDefault();event.target.click()}
  });
  window.addEventListener('hashchange',()=>close());
  window.addEventListener('voz-session-ended',()=>close());
  window.addEventListener('classroom-loaded',()=>{if(popover.open)sync()});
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
