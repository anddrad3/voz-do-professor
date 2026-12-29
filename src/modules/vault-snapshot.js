// Only retain snapshots of public catalog items that can be reopened after catalog changes.
// A withdrawn story must never reappear from a private copy.
export function vaultSnapshot(data) {
  const ids = new Set(data.favorites);
  const savedRecords = (data.savedRecords || []).filter(
    (r) => ids.has(r?.id) && ['content', 'school', 'opportunity'].includes(r.kind),
  );
  return structuredClone({ ...data, savedRecords });
}

export function readLegacyVault(raw) {
  const data = JSON.parse(raw);
  const validArray = (list, max, validate) =>
    list === undefined || (Array.isArray(list) && list.length <= max && list.every(validate));
  const isId = (id) => typeof id === 'string' && id.length > 0;
  if (
    !Array.isArray(data?.favorites) ||
    !validArray(data.favorites, 100, isId) ||
    !validArray(
      data.savedRecords,
      100,
      (r) =>
        isId(r?.id) && ['content', 'opportunity', 'school', 'story', 'survey'].includes(r.kind),
    ) ||
    !validArray(data.chats, 20, (c) => typeof c?.text === 'string') ||
    !validArray(data.readAlerts, 1000, isId)
  )
    throw Error('Confira os dados e os limites do cofre. A cópia local foi preservada.');
  return vaultSnapshot(data);
}

export function canReadSnapshot(r, enabled) {
  if (!['content', 'school', 'opportunity'].includes(r?.kind)) return false;
  if (r.kind !== 'opportunity') return enabled(r.kind);
  return enabled(
    ['Concurso público', 'Processo simplificado'].includes(r.type) ? 'contests' : 'opportunity',
  );
}

// Limpar a sala não equivale a apagar a identidade e a região da conta.
export function clearedClassroom({ profile, preferences, view }) {
  return structuredClone({ favorites: [], profile, preferences, view });
}
