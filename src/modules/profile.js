import { canReadSnapshot } from './vault-snapshot.js';
import { editedPhoto } from './photo-editor.js';
import { profileEditor } from './profile-editor.js';
import { state, loadRecords, savePrivate, enabled } from '../api.js';
import { savedChats } from './assistant.js';
import { viewControls, h, recordCards, empty, notice, icon } from '../ui.js';
export async function profile(options = {}) {
  if (!enabled('members'))
    return empty(
      'Minha Sala de Aula',
      'Contas temporariamente indisponíveis. A leitura continua aberta.',
    );
  if (!options.private)
    return (await import('./member-profile.js')).memberProfile(() => profile({ private: true }));
  const p = state.profile;
  const feeds = await Promise.allSettled(
    ['content', 'school', 'opportunity', 'story', 'survey'].map((k) => loadRecords(k)),
  );
  const all = feeds.flatMap((result) => (result.status === 'fulfilled' ? result.value : []));
  const partial = feeds.some((result) => result.status === 'rejected');
  const saved = new Map(
    state.savedRecords.filter((r) => canReadSnapshot(r, enabled)).map((r) => [r.id, r]),
  );
  all.filter((r) => state.favorites.has(r.id)).forEach((r) => saved.set(r.id, r));
  const favorites = [...saved.values()].filter((r) => state.favorites.has(r.id));
  favorites.forEach((r) => state.records.set(r.id, r));
  return (
    (partial
      ? notice('Parte do catálogo está indisponível. Seus dados salvos foram preservados.')
      : '') +
    (enabled('preferences') ? profileEditor(p) : '') +
    `<div class="room-utility"><button class="button small" data-action="theme-system">${icon('sun')}Usar tema do dispositivo</button></div>` +
    (enabled('favorites')
      ? `<div class="section-title"><h2>Publicações que você salvou</h2></div>${viewControls(state)}<div class="masonry">${favorites.length ? recordCards(favorites, state) : empty('Nenhum favorito salvo', 'Use o marcador nos cards para guardar publicações na conta.')}</div>`
      : '') +
    (enabled('alerts') ? savedChats() : '')
  );
}
export const notifications = profile;
export async function submitProfile(type, form, v) {
  if (type !== 'local-profile') return false;
  const photo = editedPhoto(form);
  const prior = { profile: state.profile, preferences: state.preferences, filters: state.filters };
  const owner = state.memberUser;
  state.profile = {
    ...state.profile,
    name: String(v.name || '')
      .trim()
      .slice(0, 60),
    avatar: v.removeAvatar ? '' : photo || state.profile.avatar || '',
    discipline: v.discipline.trim(),
  };
  const pending = state.profile;
  try {
    await savePrivate();
  } catch (error) {
    if (owner === state.memberUser && state.profile === pending) Object.assign(state, prior);
    throw error;
  }
  return true;
}
