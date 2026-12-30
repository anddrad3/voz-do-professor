import { state, loadRecords, api, enabled } from '../api.js';
import { viewControls, h, heading, card, dialog, empty, icon, refreshIcons } from '../ui.js';

import { refreshMember } from './member-client.js';
export function formLinks() {
  return enabled('members') && enabled('voice')
    ? `<button type="button" class="button primary" data-action="new-story">${icon('plus')}Adicionar relato</button>`
    : '';
}
export async function voice() {
  const stories = await loadRecords('story');
  const mural=stories.length?(await import('./relatos.js')).relatosMural(stories,{favoritos:state.favorites}):empty('Nenhum relato publicado','Somente relatos autorizados e aprovados aparecem aqui.');
  const surveys = await loadRecords('survey');
  return (
    heading(
      'Sua experiência importa',
      'Voz do Professor',
      'Compartilhe sua vivência com a comunidade. Todo relato passa por moderação antes de ser publicado.',
    ) +
    (enabled('members')
      ? `<div class="form-actions">${formLinks()}<a href="#/perfil/envios" class="button">Meus envios</a></div><div class="member-panel" data-story-editor data-cs="skip"></div>`
      : '') +
    `<div class="section-title"><h2>Relatos publicados</h2></div>${mural}` +
    (enabled('survey')
      ? `<div class="section-title"><h2>Temas de escuta</h2></div>${viewControls(state)}<div class="masonry">${surveys.map((r) => card(r, state)).join('')}</div>`
      : '')
  );
}
export async function survey(id) {
  const r = await api(`/record/${encodeURIComponent(id)}`);
  return (
    heading('Tema de escuta', r.title, r.purpose) +
    `<article class="card">${r.questions.map((q) => `<h3>${h(q.label)}</h3>`).join('')}<p>Para participar, envie seu relato pela conta e mencione o tema.</p>${formLinks()}</article>`
  );
}
export async function story() {
  if (!enabled('voice') || !enabled('members')) return;
  const slot = document.querySelector('[data-story-editor]');
  if (!slot) {
    location.hash = '#/voz/novo';
    return;
  }
  if (slot.querySelector('form')) {
    slot.querySelector('input')?.focus();
    return;
  }
  if (slot.dataset.loading) return;
  slot.dataset.loading = 'true';
  try {
    const session = await refreshMember();
    if (!slot.isConnected) return;
    if (!session.user) {
      dialog(
        'Quer publicar um relato?',
        `<p>Crie uma conta gratuita ou entre para enviar seu relato e acompanhar a moderação. Você pode publicar como anônimo.</p><div class="form-actions"><a href="#/perfil/cadastro" class="button primary">Criar conta</a><a class="button" href="#/perfil">Entrar</a></div>`,
      );
      return;
    }
    const markup = await (await import('./member-submissions.js')).submissionForm();
    if (!slot.isConnected || state.memberUser?.id !== session.user.id) return;
    slot.innerHTML = markup;
    refreshIcons();
    slot.scrollIntoView({ block: 'start', behavior: 'instant' });
    slot.querySelector('input')?.focus({ preventScroll: true });
  } finally {
    delete slot.dataset.loading;
  }
}
export function withdrawal() {
  location.hash = '#/perfil';
}
