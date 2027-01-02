import { state, enabled, setPrivateSaver } from '../api.js';
import { unlockPrivateVault, openPrivate } from '../../shared/private-vault.js';
import { vaultSnapshot, readLegacyVault, clearedClassroom } from './vault-snapshot.js';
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
  const initialSession = session;
  const response = await fetch(`${import.meta.env?.BASE_URL || '/'}api/member${path}`, {
    method,
    credentials: 'same-origin',
    cache: 'no-store',
    referrerPolicy: 'no-referrer',
    headers: {
      'Content-Type': 'application/json',
      ...(session?.csrf ? { 'X-CSRF-Token': session.csrf } : {}),
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
  if (response.status === 401 && session && initialSession === session && !['/mfa/start','/setup/swap','/setup/codes'].includes(path)) {
    lockMember();
    throw Error('Sessão encerrada. Entre na Minha Sala de Aula.');
  }
  if (response.status === 404 && method === 'GET' && path.startsWith('/vault/')) return null;
  if (response.ok && method !== 'GET' && session) arm();
  const data = await response.json().catch(() => {
    throw Error('Servidor indisponível. Tente novamente em instantes.');
  });
  if (!response.ok)
    throw Object.assign(Error(data.error || 'Operação indisponível.'), { status: response.status });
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
  state.legacy = false;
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
  if (active) {
    window.dispatchEvent(new CustomEvent('voz-local-cleared', { detail: { sessionOnly: true } }));
    window.dispatchEvent(new Event('voz-session-ended'));
  }
}
export function acceptMemberSession(data) {
  const previous = session;
  if (previous && previous.user.id !== data.user.id) lockMember();
  if (!previous) generation++;
  session = { user: data.user, csrf: data.csrf, expiresAt: data.expiresAt };
  state.memberUser = data.user;
  if(!previous)queueMicrotask(()=>window.dispatchEvent(new Event('voz-member-ready')));
  arm(data.idleDeadline);
  return data;
}
let refreshing;
export async function refreshMember() {
  const epoch = generation,
    current = session;
  if (refreshing?.epoch === epoch) return refreshing.promise;
  const promise = memberRequest('/session').then((data) => {
    if (epoch !== generation || session !== current) return { user: session?.user || null };
    if (!data.user) {
      if (current) {
        lockMember();
        toast('Sua sessão foi encerrada. Entre novamente ou crie uma conta se o perfil foi removido.');
      }
      return data;
    }
    return acceptMemberSession(data);
  });
  refreshing = { epoch, promise };
  try {
    return await promise;
  } finally {
    if (refreshing?.promise === promise) refreshing = null;
  }
}
export async function memberHeaders() {
  await refreshMember();
  if (!session?.user) throw Error('Entre na Minha Sala de Aula para consultar a IA.');
  return { 'Content-Type': 'application/json', 'X-CSRF-Token': session.csrf };
}
let syncing;
export async function syncClassroom() {
  if (!session?.user || state.vaultReady) return;
  const owner = session.user.id,
    epoch = generation;
  if (syncing?.epoch === epoch) return syncing.task;
  const task = (async () => {
    const result = await memberRequest('/space');
    const data = result.payload ? await unpackState(JSON.parse(result.payload)) : {};
    if (epoch !== generation || owner !== session?.user?.id) return;
    applyPrivate(data);
    revision = result.revision;
    state.legacy = !!result.legacy && !revision;
    state.vaultReady = true;
    window.dispatchEvent(new Event('classroom-loaded'));
  })();
  syncing = { task, epoch };
  try {
    await task;
  } finally {
    if (syncing?.task === task) syncing = null;
  }
}
export async function unlockMember(phrase) {
  if (!state.legacy || revision) throw Error('Importação indisponível.');
  const epoch = generation;
  const keys = await memberRequest('/keys');
  const key = await unlockPrivateVault(keys.publicKey, keys.backup, phrase);
  const item = await memberRequest('/vault/' + itemId);
  if (!item) throw Error('Não há itens antigos.');
  const data = await unpackState(await openPrivate(item.envelope, key, context()));
  if (epoch !== generation || revision) throw Error('A sessão mudou.');
  await savePrivateState(data);
  if (epoch !== generation) return;
  applyPrivate(data);
  state.legacy = false;
}
function context() {
  return `member:${session.user.id}:item:${itemId}`;
}
async function packState(data) {
  const bytes = new TextEncoder().encode(JSON.stringify(data));
  if (bytes.length > 2000000) throw Error('A conta excedeu o limite. Remova itens grandes.');
  if (bytes.length < 60000 || !globalThis.CompressionStream) return data;
  const stream = new Blob([bytes]).stream().pipeThrough(new CompressionStream('gzip'));
  const packed = new Uint8Array(await new Response(stream).arrayBuffer());
  if (packed.length > 419900)
    throw Error('Sem espaço na conta. Reduza o número de itens ou o tamanho da foto.');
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
      throw Error('Dados inválidos.');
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
  if (!state.vaultReady || !session?.user) throw Error('Entre na Minha Sala de Aula para salvar.');
  const epoch = generation,
    snapshot = vaultSnapshot(data);
  saving = saving
    .catch(() => {})
    .then(async () => {
      const payload = JSON.stringify(await packState(snapshot));
      if (epoch !== generation || !state.vaultReady) throw Error('Sessão alterada.');
      const result = await memberRequest('/space', 'PUT', {
        revision,
        payload,
        favorites: snapshot.favorites || [],
      });
      if (epoch !== generation) throw Error('Sessão alterada.');
      revision = result.revision;
      state.legacy = false;
      window.dispatchEvent(new Event('classroom-loaded'));
    });
  return saving;
}
export async function importOldLocal() {
  if (revision)
    throw Error('Importação disponível apenas em uma conta vazia para evitar substituir itens.');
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
  const result = await memberRequest('/space');
  if (!result?.payload || result.revision !== revision || session?.user?.id !== id)
    throw Error('Importação não confirmada.');
  const migrated = await unpackState(JSON.parse(result.payload));
  if (!state.vaultReady || session?.user?.id !== id) throw Error('Sessão alterada.');
  if (JSON.stringify(migrated) !== JSON.stringify(data))
    throw Error('Os itens não conferem. A cópia antiga foi preservada.');
  applyPrivate(migrated);
  if (localStorage.getItem('voz-local-v2') === raw) localStorage.removeItem('voz-local-v2');
}
export async function erasePrivateState() {
  await saving.catch(() => {});
  const emptyRoom = clearedClassroom(state);
  await savePrivateState(emptyRoom);
  applyPrivate(emptyRoom);
}
setPrivateSaver((data) =>
  savePrivateState(data)
    .then(() => toast('Salvo na Minha Sala de Aula.'))
    .catch(async (e) => {
      state.cacheWarning = true;
      if (e.status === 409 && session) {
        state.vaultReady = false;
        await syncClassroom();
      }
      toast('Não foi sincronizado: ' + e.message);
      throw e;
    }),
);
if (typeof window !== 'undefined') {
  let activity = 0;
  const touch = () => {
    if (!session?.user || Date.now() - activity < 60000) return;
    activity = Date.now();
    void memberRequest('/activity', 'POST', {}).catch(error => {
      if (!session) toast(error.message);
    });
  };
  window.addEventListener('pointerdown', touch, { passive: true });
  window.addEventListener('keydown', touch, { passive: true });
  window.addEventListener('pageshow', (e) => {
    if (e.persisted) location.reload();
  });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && session) {
      if (Date.now() >= deadline) lockMember();
      else void refreshMember().catch(() => toast('Conexão indisponível. Confira sua rede.'));
    }
  });
  window.addEventListener('pagehide', () => {
    lockMember();
  });
}
