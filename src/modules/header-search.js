import './header-search.css';
const trigger = document.querySelector('[data-action="search"]');
const header = trigger.closest('.header-inner');
const form = header.querySelector('.inline-search');
export function closeSearch(restore = false) {
  if (form.hidden) return;
  form.hidden = true;
  header.classList.remove('searching');
  trigger.setAttribute('aria-expanded', 'false');
  if (restore) trigger.focus();
}
export function openSearch() {
  header.classList.add('searching');
  trigger.setAttribute('aria-expanded', 'true');
  form.hidden = false;
  form.elements.q.focus();
  form.elements.q.select();
}
form.querySelector('[data-close-search]').onclick = () => closeSearch(true);
form.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    e.preventDefault();
    closeSearch(true);
  }
});
document.addEventListener('pointerdown', (e) => {
  if (!form.contains(e.target) && !trigger.contains(e.target)) closeSearch();
});
document.addEventListener('focusin', (e) => {
  if (!form.contains(e.target) && e.target !== trigger) closeSearch();
});
window.addEventListener('hashchange', () => closeSearch());
