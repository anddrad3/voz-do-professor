import './relato-form.css';
import { relatoForm } from './relato-form.js';
import { state, enabled } from '../api.js';
import { h } from '../ui.js';
import { STORY_CATEGORIES } from '../../shared/story-categories.js';
import { sealPrivate } from '../../shared/private-vault.js';
import { memberRequest } from './member-client.js';
const labels = {
  pending: 'Em moderação',
  approved: 'Aprovado',
  rejected: 'Não aprovado',
  withdrawn: 'Retirado a seu pedido',
};
export async function submissionForm() {
  if (!enabled('voice')) return '';
  const key = await memberRequest('/inbox-key');
  if (!key)
    return '<article class="card"><h2>Enviar relato</h2><p>A caixa privada de moderação ainda está sendo preparada. O formulário será liberado após o responsável configurar sua chave.</p></article>';
  return relatoForm({ categorias: STORY_CATEGORIES });
}
export async function submissionStatus() {
  const rows = await memberRequest('/submissions');
  return `<section class="card"><h2>Meus envios</h2>${rows.length ? rows.map((r) => `<article><strong>${h(labels[r.status])}</strong>${r.status==='approved' && !r.record_id ? '<p>Este relato não está disponível no portal.</p>' : ''}<p>${h(new Date(r.created_at).toLocaleString('pt-BR'))}</p>${r.note ? `<p>${h(r.note)}</p>` : ''}${r.record_id && r.status === 'approved' ? `<a href="#/detalhe/${encodeURIComponent(r.record_id)}">Ver publicação</a>` : ''}${['pending', 'approved'].includes(r.status) ? `<button class="button small" data-member-withdraw="${h(r.id)}">Retirar autorização</button>` : ''}</article>`).join('') : '<p>Nenhum relato enviado.</p>'}</section>`;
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
