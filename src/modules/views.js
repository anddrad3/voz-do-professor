import { state } from '../api.js';
import { publicViewLabel } from './public-views.js';
import { TERMS_VERSION } from '../../shared/terms.js';
import { VIEW_PAGES } from '../../shared/views.js';
const base = import.meta.env.BASE_URL + 'api/views';
let timer,
  generation = 0,
  current;
export function hydrateViews(page, id) {
  clearInterval(timer);
  const stamp = ++generation;
  current = { page, id };
  if (!VIEW_PAGES.includes(page)) return;
  const update = (n) =>
    document.querySelectorAll('[data-view-count]').forEach((el) => {
      if (el.dataset.viewCount !== id) return;
      const label = publicViewLabel(n);
      el.hidden = !label;
      el.textContent = label;
    });
  async function poll() {
    if (document.hidden || stamp !== generation || page !== 'detalhe') return;
    try {
      const r = await fetch(base + '/' + encodeURIComponent(id));
      if (r.ok && stamp === generation) update((await r.json()).views);
    } catch {}
  }
  async function count() {
    if (document.hidden || navigator.globalPrivacyControl || navigator.doNotTrack === '1') return;
    try {
      if (state.memberUser?.termsVersion !== TERMS_VERSION) return;
      // No query, location, visitor identifier or raw URL leaves the browser.
      const key = 'voz-view:' + page + (page === 'detalhe' ? ':' + id : '');
      if (Date.now() - Number(sessionStorage.getItem(key) || 0) < 1800000) return;
      const r = await fetch(base, {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          page,
          ...(page === 'detalhe' ? { recordId: id } : {}),
          consentVersion: TERMS_VERSION,
        }),
      });
      if (r.ok) {
        sessionStorage.setItem(key, String(Date.now()));
        if (r.status === 200 && page === 'detalhe' && stamp === generation)
          update((await r.json()).views);
      }
    } catch {}
  }
  void count();
  void poll();
  if (page === 'detalhe') timer = setInterval(poll, 15000);
}
window.addEventListener('voz-member-ready', () => {
  if (current) hydrateViews(current.page, current.id);
});
