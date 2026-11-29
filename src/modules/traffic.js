import { trafficSource } from '../../shared/traffic.js';
import { TERMS_VERSION } from '../../shared/terms.js';
const source = trafficSource(location.href, document.referrer);
const url = new URL(location.href);
for (const key of [...url.searchParams.keys()])
  if (/^utm_|^(fbclid|gclid)$/i.test(key)) url.searchParams.delete(key);
if (url.href !== location.href)
  history.replaceState(history.state, '', url.pathname + url.search + url.hash);
let sent = false;
export function collectTraffic() {
  if (sent || navigator.globalPrivacyControl || navigator.doNotTrack === '1') return;
  try {
    if (localStorage.getItem('voz-terms-accepted') !== TERMS_VERSION) return;
    const key = 'voz-traffic-at',
      previous = Number(sessionStorage.getItem(key) || 0);
    if (Date.now() - previous < 30 * 60000) return;
    sent = true;
    fetch(`${import.meta.env.BASE_URL}api/traffic`, {
      method: 'POST',
      credentials: 'omit',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ source, consentVersion: TERMS_VERSION }),
      keepalive: true,
    })
      .then((response) => {
        if (response.ok) sessionStorage.setItem(key, String(Date.now()));
      })
      .catch(() => {});
  } catch {}
}
window.addEventListener('voz-terms-accepted', collectTraffic);
