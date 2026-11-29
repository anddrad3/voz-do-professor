export const TRAFFIC_SOURCES = [
  'Instagram',
  'Facebook',
  'WhatsApp',
  'Google',
  'Outras buscas',
  'GitHub',
  'Outras referências',
  'Direto ou não identificado',
];
export function trafficSource(href, referrer = '') {
  let url;
  try {
    url = new URL(href);
  } catch {
    return TRAFFIC_SOURCES.at(-1);
  }
  const source = (url.searchParams.get('utm_source') || '').toLowerCase();
  const aliases = {
    ig: 'Instagram',
    instagram: 'Instagram',
    fb: 'Facebook',
    facebook: 'Facebook',
    whatsapp: 'WhatsApp',
    wa: 'WhatsApp',
    google: 'Google',
    github: 'GitHub',
  };
  if (Object.hasOwn(aliases, source)) return aliases[source];
  let host = '';
  try {
    const ref = new URL(referrer);
    if (ref.origin === url.origin) return TRAFFIC_SOURCES.at(-1);
    host = ref.hostname.toLowerCase();
  } catch {}
  const is = (suffix) => host === suffix || host.endsWith('.' + suffix);
  if (is('instagram.com')) return 'Instagram';
  if (is('facebook.com') || is('fb.com')) return 'Facebook';
  if (is('whatsapp.com') || is('wa.me')) return 'WhatsApp';
  if (is('github.com')) return 'GitHub';
  if (is('google.com') || is('google.com.br')) return 'Google';
  if (['bing.com', 'duckduckgo.com', 'search.yahoo.com'].some(is)) return 'Outras buscas';
  return host || source ? 'Outras referências' : TRAFFIC_SOURCES.at(-1);
}
