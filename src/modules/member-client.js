import { state, enabled, setPrivateSaver } from '../api.js';
import {
  createPrivateVault,
  unlockPrivateVault,
  sealPrivate,
  openPrivate,
} from '../../shared/private-vault.js';
import { vaultSnapshot, readLegacyVault } from './vault-snapshot.js';
import { toast } from '../ui.js';
let generation = 0;
let deadline = 0,
  expiryTimer;
let session = null,
  privateKey = null,
  publicKey = null,
  revision = 0,
  saving = Promise.resolve();
const itemId = '00000000-0000-4000-8000-000000000001';
export async function memberRequest(path, method = 'GET', body) {
  const response = await fetch(`${import.meta.env.BASE_URL}api/member${path}`, {
    method,
    credentials: 'same-origin',
    referrerPolicy: 'no-referrer',
    headers: {
      'Content-Type': 'application/json',
      ...(session?.csrf ? { 'X-CSRF-Token': session.csrf } : {}),
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
  if (response.status === 401 && session && path !== '/mfa/start') {
    lockMember();
    throw Error('Sessão encerrada. Entre na Minha Sala de Aula.');
  }
  if (response.status === 404 && method === 'GET' && path.startsWith('/vault/')) return null;
  if (response.ok && method !== 'GET' && session) arm();
  const data = await response.json();
  if (!response.ok) throw Error(data.error || 'Operação indisponível.');
  return data;
}
function arm(idleDeadline = Date.now() + 900000) {
  clearTimeout(expiryTimer);
  deadline = Math.min(idleDeadline, session.expiresAt || Infinity);
  expiryTimer = setTimeout(() => lockMember(), Math.max(0, deadline - Date.now()));
}
export function lockMember() {
  generation++;
  const active = !!session;
  clearTimeout(expiryTimer);
  session = null;
  privateKey = null;
  publicKey = null;
  revision = 0;
  state.memberUser = null;
  state.vaultReady = false;
  state.view = 'grid';
  state.favorites = new Set();
  state.savedRecords = [];
  state.chats = [];
  state.profile = {};
  state.readAlerts = [];
  state.preferences = { news: true, legislation: true, opportunities: true };
  state.filters = {};
  state.currentAlerts = [];
  if (active) {
    window.dispatchEvent(new CustomEvent('voz-local-cleared', { detail: { sessionOnly: true } }));
    window.dispatchEvent(new Event('voz-session-ended'));
  }
}
export function acceptMemberSession(data) {
  const previous = session;
  if (previous && previous.user.id !== data.user.id) lockMember();
  session = { user: data.user, csrf: data.csrf, expiresAt: data.expiresAt };
  state.memberUser = data.user;
  arm(data.idleDeadline);
  return data;
}
export async function refreshMember() {
  const data = await memberRequest('/session');
  if (!data.user) {
    lockMember();
    return data;
  }
  if (session?.user?.id && session.user.id !== data.user.id) lockMember();
  return acceptMemberSession(data);
}
export async function memberHeaders() {
  await refreshMember();
  if (!session?.user) throw Error('Entre na Minha Sala de Aula para consultar a IA.');
  return { 'Content-Type': 'application/json', 'X-CSRF-Token': session.csrf };
}
export async function unlockMember(phrase) {
  if (!session?.user) throw Error('Entre na sua conta primeiro.');
  const user = session.user.id,
    current = generation;
  const check = () => {
    if (current !== generation || session?.user.id !== user) throw Error('Sessão alterada.');
  };
  let recipient, key;
  const keys = await memberRequest('/keys');
  if (keys.publicKey) {
    recipient = keys.publicKey;
    key = await unlockPrivateVault(recipient, keys.backup, phrase);
  } else {
    const created = await createPrivateVault(phrase);
    check();
    await memberRequest('/keys', 'POST', { publicKey: created.publicKey, backup: created.backup });
    key = created.privateKey;
    recipient = created.publicKey;
  }

  check();
  const item = await memberRequest('/vault/' + itemId);
  check();
  const data = item ? await unpackState(await openPrivate(item.envelope, key, context())) : {};
  check();
  privateKey = key;
  publicKey = recipient;
  revision = item?.revision || 0;
  applyPrivate(data);
  state.vaultReady = true;
  return !!item;
}
function context() {
  return `member:${session.user.id}:item:${itemId}`;
}
async function packState(data) {
  const bytes = new TextEncoder().encode(JSON.stringify(data));
  if (bytes.length > 2000000) throw Error('O cofre excedeu o limite. Remova itens grandes.');
  if (bytes.length < 60000 || !globalThis.CompressionStream) return data;
  const stream = new Blob([bytes]).stream().pipeThrough(new CompressionStream('gzip'));
  const packed = new Uint8Array(await new Response(stream).arrayBuffer());
  if (packed.length > 67400)
    throw Error('Sem espaço no cofre. Reduza o número de itens ou o tamanho da foto.');
  let text = '';
  for (let n = 0; n < packed.length; n += 8192)
    text += String.fromCharCode(...packed.subarray(n, n + 8192));
  return { gzip: btoa(text) };
}
async function unpackState(data) {
  if (!data.gzip) return data;
  const r = new Blob([Uint8Array.from(atob(data.gzip), (x) => x.charCodeAt(0))])
    .stream()
    .pipeThrough(new DecompressionStream('gzip'))
    .getReader();
  let size = 0;
  const chunks = [];
  while (true) {
    const { value, done } = await r.read();
    if (done) break;
    if ((size += value.length) > 2000000) {
      await r.cancel();
      throw Error('Cofre inválido.');
    }
    chunks.push(value);
  }
  return JSON.parse(await new Blob(chunks).text());
}
function applyPrivate(data) {
  state.view = data.view === 'list' ? 'list' : 'grid';
  state.favorites = new Set(
    Array.isArray(data.favorites)
      ? data.favorites.filter((x) => typeof x === 'string').slice(0, 100)
      : [],
  );
  state.savedRecords = Array.isArray(data.savedRecords) ? data.savedRecords.slice(-100) : [];
  state.profile = data.profile && typeof data.profile === 'object' ? data.profile : {};
  state.chats = Array.isArray(data.chats)
    ? data.chats.filter((c) => c && typeof c.text === 'string').slice(-20)
    : [];
  state.readAlerts = Array.isArray(data.readAlerts) ? data.readAlerts.slice(-1000) : [];
  state.preferences = data.preferences || { news: true, legislation: true, opportunities: true };
}
export async function savePrivateState(data) {
  if (!state.vaultReady || !session?.user || !privateKey)
    throw Error('Entre na Minha Sala de Aula e desbloqueie seu cofre para salvar.');
  const recipient = publicKey,
    owner = session.user.id,
    ctx = context();
  const snapshot = vaultSnapshot(data);
  const current = generation;
  const active = () => current === generation && owner === session?.user?.id && state.vaultReady;
  saving = saving
    .catch(() => {})
    .then(async () => {
      if (!active()) throw Error('Cofre bloqueado.');
      const envelope = await sealPrivate(await packState(snapshot), recipient, ctx);
      if (!active()) throw Error('Cofre bloqueado.');
      const result = await memberRequest('/vault/' + itemId, 'PUT', { envelope, revision });
      if (!active()) throw Error('Sessão alterada.');
      revision = result.revision;
    });
  return saving;
}
export async function importOldLocal() {
  if (revision)
    throw Error('Importação disponível apenas em um cofre vazio para evitar substituir itens.');
  if (
    !confirm(
      'Importar seus dados para esta conta? Notícias, escolas e vagas mantêm cópias privadas. Relatos e pesquisas ficam só como referências. A cópia antiga deste navegador será removida após a conferência.',
    )
  )
    return;
  const raw = localStorage.getItem('voz-local-v2');
  if (!raw) throw Error('Nenhum dado antigo encontrado neste navegador.');
  const data = readLegacyVault(raw);
  const id = session.user.id;
  await savePrivateState(data);
  const result = await memberRequest('/vault/' + itemId);
  if (!result || result.revision !== revision || session?.user.id !== id)
    throw Error('A importação não foi confirmada. Cópia antiga preservada.');
  const migrated = await unpackState(await openPrivate(result.envelope, privateKey, context()));
  if (!state.vaultReady || session?.user?.id !== id) throw Error('Sessão alterada.');
  if (JSON.stringify(migrated) !== JSON.stringify(data))
    throw Error('Os itens não conferem. A cópia antiga foi preservada.');
  applyPrivate(migrated);
  if (localStorage.getItem('voz-local-v2') === raw) localStorage.removeItem('voz-local-v2');
}
export async function erasePrivateState() {
  await saving.catch(() => {});
  if (revision) await memberRequest('/vault/' + itemId, 'DELETE', {});
  revision = 0;
  applyPrivate({});
}
setPrivateSaver((data) =>
  savePrivateState(data)
    .then(() => toast('Salvo no cofre privado.'))
    .catch((e) => {
      state.cacheWarning = true;
      lockMember();
      toast('Não foi sincronizado: ' + e.message);
      throw e;
    }),
);
if (typeof window !== 'undefined') {
  let activity = 0;
  const touch = () => {
    if (!session?.user || Date.now() - activity < 60000) return;
    activity = Date.now();
    void memberRequest('/activity', 'POST', {}).catch(() => {});
  };
  window.addEventListener('pointerdown', touch, { passive: true });
  window.addEventListener('keydown', touch, { passive: true });
  window.addEventListener('pageshow', (e) => {
    if (e.persisted) location.reload();
  });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && session) {
      if (Date.now() >= deadline) lockMember();
      else void refreshMember().catch(() => lockMember());
    }
  });
  window.addEventListener('pagehide', () => {
    privateKey = null;
    publicKey = null;
    state.vaultReady = false;
  });
}
