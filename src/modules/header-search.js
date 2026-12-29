import './header-search.css';
const trigger = document.querySelector('[data-action="search"]');
const header = trigger.closest('.header-inner');
const form = header.querySelector('.inline-search');
export function closeSearch(restore = false) {
  if (form.hidden) return;
  if (restore && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    const animation = action.animate([{ rotate: '0deg' }, { rotate: '180deg', opacity: 0 }], {
      duration: 190,
      easing: 'ease-in',
    });

    animation.onfinish = () => {
      if (!action.classList.contains('ready')) {
        closeSearch();
        trigger.focus({ preventScroll: true });
      }
    };
    return;
  }
  form.hidden = true;
  header.classList.remove('searching');
  trigger.setAttribute('aria-expanded', 'false');
  if (restore) trigger.focus();
}
export function openSearch() {
  header.classList.add('searching');
  trigger.setAttribute('aria-expanded', 'true');
  form.hidden = false;
  sync();
  form.elements.q.focus();
  form.elements.q.select();
}
const action = form.querySelector('[data-close-search]');
function sync() {
  const ready = !!form.elements.q.value.trim();
  action.classList.toggle('ready', ready);
  action.type = ready ? 'submit' : 'button';
  action.setAttribute('aria-label', ready ? 'Pesquisar' : 'Fechar busca');
}
form.elements.q.addEventListener('input', sync);
action.onclick = () => {
  if (action.type === 'button') closeSearch(true);
};
form.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    e.preventDefault();
    closeSearch();
    trigger.focus();
  }
});
document.addEventListener('pointerdown', (e) => {
  if (!form.contains(e.target) && !trigger.contains(e.target)) closeSearch();
});
document.addEventListener('focusin', (e) => {
  if (!form.contains(e.target) && e.target !== trigger) closeSearch();
});
window.addEventListener('hashchange', () => closeSearch());
