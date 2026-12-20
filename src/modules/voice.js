import { state, loadRecords, api, enabled } from '../api.js';
import { viewControls, h, heading, card, notice, external, dialog, empty } from '../ui.js';
export function formLinks(){return '<a class="button primary" href="#/perfil">Minha Sala de Aula</a>'}
export async function voice() {
  const stories = await loadRecords('story');
  const surveys = await loadRecords('survey');
  return (
    heading(
      'Sua experiência importa',
      'Voz do Professor',
      'Compartilhe sua vivência com a comunidade. Todo relato passa por moderação antes de ser publicado.',
    ) +
    (enabled('members')
      ? '<article class="card"><h2>Enviar pelo portal</h2><p>Crie sua conta ou entre na Minha Sala de Aula para enviar um relato. Escolha até cinco temas e decida se deseja assinar. Acompanhe a revisão e retire a autorização pela sua conta.</p><a href="#/perfil" class="button primary">Abrir Minha Sala de Aula</a></article>'
      : '') +
    `<div class="section-title"><h2>Relatos publicados</h2></div>${viewControls(state)}<div class="masonry">${stories.map((r) => card(r, state)).join('') || empty('Nenhum relato publicado', 'Somente relatos autorizados e adicionados pelo responsável aparecem aqui.')}</div>` +
    (enabled('survey')
      ? `<div class="section-title"><h2>Temas de escuta</h2></div>${viewControls(state)}<div class="masonry">${surveys.map((r) => card(r, state)).join('')}</div>`
      : '')
  );
}
export async function survey(id) {
  const r = await api(`/record/${encodeURIComponent(id)}`);
  return (
    heading('Tema de escuta',r.title,r.purpose)+`<article class="card">${r.questions.map(q=>`<h3>${h(q.label)}</h3>`).join('')}<p>Para participar, envie seu relato pela conta e mencione o tema.</p>${formLinks()}</article>`
  );
}
export function story(){location.hash='#/perfil'}
export const withdrawal = story;
