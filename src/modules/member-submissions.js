import { state, enabled } from '../api.js';
import { h, field, check, select } from '../ui.js';
import { STORY_CATEGORIES } from '../../shared/story-categories.js';
import { sealPrivate } from '../../shared/private-vault.js';
import { memberRequest } from './member-client.js';
const labels = {
  pending: 'Em moderação',
  approved: 'Publicado',
  rejected: 'Não aprovado',
  withdrawn: 'Retirado a seu pedido',
};
export async function submissionForm() {
  if (!enabled('voice')) return '';
  const key = await memberRequest('/inbox-key');
  if (!key)
    return '<article class="card"><h2>Enviar relato</h2><p>A caixa privada de moderação ainda está sendo preparada. O formulário será liberado após o responsável configurar sua chave.</p></article>';
  return `<article class="card"><h2>Sua experiência pode ajudar outros professores</h2><p>Envie pela sua conta. Para fotos próprias ou autorizadas, siga as orientações de envio por e-mail no PDF. Só a moderação poderá abrir o texto antes da publicação. Não identifique alunos, menores de idade ou terceiros.</p><form data-form="member-story" class="stack">${field('title', 'Título do relato', '', 'text', 'required minlength="3" maxlength="240"')}<label>Seu relato<textarea name="body" rows="8" required minlength="20" maxlength="12000"></textarea></label>${field('author', 'Nome ou pseudônimo público, se desejar', '', 'text', 'maxlength="100"')}${check('anonymous', 'Publicar como anônimo', true)}<fieldset><legend>Marque até cinco categorias</legend><div class="story-category-options">${STORY_CATEGORIES.map((c) => `<label><input type="checkbox" name="categories" value="${h(c)}">${h(c)}</label>`).join('')}</div></fieldset>${select('state', 'Estado (opcional)', 'AC AL AP AM BA CE DF ES GO MA MT MS MG PA PB PR PE PI RJ RN RS RO RR SC SP SE TO'.split(' '), state.profile.state || '')}${field('city', 'Cidade (opcional)', state.profile.city || '', 'text', 'maxlength="80"')}${check('consent', 'Autorizo a moderação a ler e publicar este relato conforme o nome ou anonimato escolhido. Confirmo que retirei dados pessoais de terceiros.')}<p class="muted small-text">Seu identificador da conta permanece restrito à gestão. A aprovação torna o relato público; ele deixa de ser confidencial. Você pode acompanhar o envio e retirar sua autorização em “Meus envios”.</p><button class="button primary">Enviar para moderação</button></form></article>`;
}
export async function submissionStatus() {
  const rows = await memberRequest('/submissions');
  return `<section class="card"><h2>Meus envios</h2>${rows.length ? rows.map((r) => `<article><strong>${h(labels[r.status])}</strong><p>${h(new Date(r.created_at).toLocaleString('pt-BR'))}</p>${r.note ? `<p>${h(r.note)}</p>` : ''}${r.record_id && r.status === 'approved' ? `<a href="#/detalhe/${encodeURIComponent(r.record_id)}">Ver publicação</a>` : ''}${['pending', 'approved'].includes(r.status) ? `<button class="button small" data-member-withdraw="${h(r.id)}">Retirar autorização</button>` : ''}</article>`).join('') : '<p>Nenhum relato enviado.</p>'}</section>`;
}
export async function submitStory(form) {
  const raw = new FormData(form),
    data = Object.fromEntries(raw),
    categories = raw.getAll('categories');
  if (!data.anonymous && !data.author.trim())
    throw Error('Marque o anonimato ou informe o nome de publicação.');
  if (data.title.trim().length < 3 || data.body.trim().length < 20)
    throw Error('Informe um título e pelo menos 20 caracteres no relato.');
  if (categories.length > 5) throw Error('Escolha no máximo cinco categorias.');
  if (!data.consent) throw Error('Confirme a autorização de publicação.');
  const key = await memberRequest('/inbox-key');
  if (!key) throw Error('Caixa de moderação indisponível.');
  const id = crypto.randomUUID(),
    story = {
      title: data.title.trim(),
      body: data.body.trim(),
      categories,
      anonymous: !!data.anonymous,
      author: data.anonymous ? '' : data.author.trim(),
      state: data.state,
      city: data.city.trim(),
      consent: true,
    };
  const envelope = await sealPrivate(
    story,
    key.publicKey,
    `submission:${state.memberUser.id}:${id}:${key.keyId}`,
  );
  await memberRequest('/submissions/' + id, 'POST', { keyId: key.keyId, envelope });
  form.reset();
}
