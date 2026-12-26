// A instalação original fica numa subpasta. No domínio próprio a raiz é explícita.
export function portalBase(origin, base) {
  const url = new URL(origin || 'https://amerindia.alwaysdata.net');
  if (
    !['http:', 'https:'].includes(url.protocol) ||
    url.username ||
    url.password ||
    url.pathname !== '/' ||
    url.search ||
    url.hash
  )
    throw Error('Origem pública inválida.');
  const prefix = base ?? (origin ? '' : '/voz-do-professor');
  if (!/^(?:\/[a-zA-Z0-9_-]+)*\/?$/.test(prefix)) throw Error('Subpasta pública inválida.');
  url.pathname = prefix.replace(/\/$/, '') + '/';
  return url.href;
}
