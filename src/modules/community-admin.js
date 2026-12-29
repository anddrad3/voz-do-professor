import { h, field, toast } from '../ui.js';
import { createPrivateVault, unlockPrivateVault, openPrivate } from '../../shared/private-vault.js';
import { STORY_CATEGORIES } from '../../shared/story-categories.js';
import './community.css';
let key = null,
  status = 'pending',
  membersPage = 1,
  queuePage = 1,
  generation = 0;
const labels = {
  pending: 'Em análise',
  approved: 'Publicados',
  rejected: 'Recusados',
  withdrawn: 'Retirados',
};
const date = (n) => h(new Date(n).toLocaleString('pt-BR'));
const btn = (op, label, value = '', disabled = false) =>
  `<button type="button" class="button small" data-op="${op}" data-value="${h(value)}" ${disabled ? 'disabled' : ''}>${h(label)}</button>`;
const pages = (name, n, more) =>
  `<div class="form-actions">${btn(name, 'Anterior', n - 1, n === 1)}<span>Página ${n}</span>${btn(name, 'Próxima', n + 1, !more)}</div>`;
export function resetCommunity() {
  key = null;
  status = 'pending';
  membersPage = queuePage = 1;
  generation++;
}
export async function communityPage(request) {
  const [inbox, users, rows] = await Promise.all([
    request('/community/inbox-key'),
    request('/community/members?page=' + membersPage),
    request('/community/submissions?status=' + status + '&page=' + queuePage),
  ]);
  return `<section class="community" data-community data-cs="skip">
 <header><div class="meta">Comunidade · ${users.total} contas</div><h1>Envios e acesso</h1><p>Revise o texto autorizado antes de publicar. Os favoritos e conversas privadas dos membros não são exibidas no painel.</p></header>
 <div class="metric-grid">${[
   [users.active, 'Contas com sessão ativa'],
   [users.protected, 'Com segundo fator'],
   [users.blocked, 'Bloqueadas'],
   [users.pending, 'Aguardando revisão'],
 ]
   .map(
     ([n, title]) =>
       `<article class="card metric"><strong>${n}</strong><span>${title}</span></article>`,
   )
   .join('')}</div>
 <article class="card"><h2>Caixa de relatos</h2>${
   key
     ? btn('lock', 'Bloquear caixa')
     : `<p>${inbox ? 'A frase abre os envios somente enquanto a caixa estiver desbloqueada.' : 'Guarde a frase em um gerenciador seguro. Sem ela não há como ler os relatos. A chave da caixa não poderá ser substituída pelo painel.'}</p>
 <form class="stack" data-inbox>${field('phrase', 'Frase privada da moderação', '', 'password', 'required minlength="16" maxlength="256" autocomplete="off"')}${inbox ? '' : field('confirm', 'Repita a frase', '', 'password', 'required minlength="16" autocomplete="off"')}<button class="button primary">${inbox ? 'Abrir caixa' : 'Criar caixa cifrada'}</button></form>`
 }
 <div class="form-actions">${Object.entries(labels)
   .map(([v, l]) => btn('status', l, v, v === status))
   .join('')}</div>
 <div aria-live="polite">${
   rows
     .slice(0, 50)
     .map(
       (r) =>
         `<article class="community-row"><div class="section-title"><strong>${date(r.created_at)} · ${h(r.id.slice(0, 8))}</strong><span>${labels[r.status]}</span></div>${r.note ? `<p>${h(r.note)}</p>` : ''}${r.status === 'pending' ? `<div class="form-actions">${btn('read', 'Examinar relato', r.id, !key)}${btn('reject', 'Recusar', r.id)}</div><div data-preview></div>` : ''}</article>`,
     )
     .join('') || '<p>Nenhum envio nesta etapa.</p>'
 }</div>${pages('queue', queuePage, rows.length > 50)}</article>
 <article class="card"><h2>Contas da comunidade</h2><p>Bloquear encerra todas as sessões dessa conta e impede novos acessos. O bloqueio preserva publicações e dados privados. Para excluir um perfil, bloqueie a conta primeiro.</p>
 ${users.items.map((u) => `<div class="community-row section-title"><div><strong>${h(u.username)}</strong><p class="muted">${date(u.created_at)} · ${u.status === 'active' ? 'Ativa' : 'Bloqueada'} · Segundo fator ${u.mfa ? 'ativo' : 'inativo'}</p></div>${btn(u.status === 'active' ? 'block' : 'unblock', u.status === 'active' ? 'Bloquear' : 'Reativar', u.id)}${u.status === 'blocked' ? btn('remove-member', 'Excluir perfil', u.id) : ''}</div>`).join('') || 'Nenhuma conta cadastrada.'}${pages('members', membersPage, membersPage * 40 < users.total)}</article></section>`;
}
function validate(s) {
  if (
    !s ||
    s.consent !== true ||
    typeof s.anonymous !== 'boolean' ||
    !['title', 'body', 'author', 'city', 'state'].every((f) => typeof s[f] === 'string') ||
    !s.title.trim() ||
    s.body.trim().length < 20 ||
    !Array.isArray(s.categories) ||
    s.categories.length > 5 ||
    !s.categories.every((v) => STORY_CATEGORIES.includes(v))
  )
    throw Error('Envio inválido ou sem autorização. Não pode ser publicado.');
  return {
    title: s.title,
    body: s.body,
    author: s.anonymous ? '' : s.author,
    anonymous: s.anonymous,
    city: s.city,
    state: s.state,
    categories: s.categories,
    consent: true,
  };
}
export function mountCommunity(request, render) {
  const root = document.querySelector('[data-community]');
  if (!root) return;
  const epoch = ++generation,
    alive = () => root.isConnected && epoch === generation;
  const previews = new Map();
  root.addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = e.target;
    if (!f.matches('[data-inbox]') || f.dataset.busy) return;
    f.dataset.busy = '1';
    try {
      const phrase = f.elements.phrase.value;
      if (f.elements.confirm && phrase !== f.elements.confirm.value)
        throw Error('As frases não coincidem.');
      const inbox = await request('/community/inbox-key');
      if (!alive()) return;
      let unlocked;
      if (inbox) unlocked = await unlockPrivateVault(inbox.publicKey, inbox.backup, phrase);
      else {
        if (!f.elements.confirm) throw Error('Reabra a área.');
        const pair = await createPrivateVault(phrase);
        if (!alive()) return;
        await request('/community/inbox-key', { publicKey: pair.publicKey, backup: pair.backup });
        unlocked = pair.privateKey;
      }
      if (!alive()) return;
      key = unlocked;
      f.reset();
      await render();
    } catch (err) {
      toast(err.name === 'OperationError' ? 'Não foi possível abrir com essa frase.' : err.message);
    } finally {
      delete f.dataset.busy;
    }
  });
  root.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-op]');
    if (!b || b.disabled) return;
    const { op, value: id } = b.dataset;
    b.disabled = true;
    try {
      if (op === 'status') {
        status = id;
        queuePage = 1;
      }
      if (op === 'lock') {
        resetCommunity();
      }
      if (op === 'queue') queuePage = Number(id);
      if (op === 'members') membersPage = Number(id);
      if (op === 'remove-member') {
        const username = b.closest('.community-row').querySelector('strong').textContent;
        const confirmation = prompt(
          'Excluir definitivamente o perfil de ' +
            username +
            '? A conta, os itens salvos, comentários e envios privados serão removidos. Relatos e trabalhos já publicados permanecem no acervo. Para confirmar, digite o identificador exato da conta.',
        );
        if (confirmation === null) return;
        if (confirmation !== username)
          throw Error('Identificador diferente. Nenhuma conta foi excluída.');
        await request('/community/members/' + id + '/remove', { username }, 'POST');
        resetCommunity();
      }
      if (op === 'block' || op === 'unblock') {
        if (
          !confirm(
            op === 'block'
              ? 'Bloquear a conta e encerrar todas as sessões?'
              : 'Reativar esta conta?',
          )
        )
          return;
        await request(
          '/community/members/' + id + '/status',
          { status: op === 'block' ? 'blocked' : 'active' },
          'PUT',
        );
      }
      if (op === 'read') {
        const [r, inbox] = await Promise.all([
          request('/community/submissions/' + id),
          request('/community/inbox-key'),
        ]);
        if (!alive() || !key) return;
        const story = validate(
          await openPrivate(
            r.envelope,
            key,
            'submission:' + r.member_id + ':' + id + ':' + inbox.keyId,
          ),
        );
        if (!alive() || !key) return;
        previews.set(id, story);
        b.closest('article').querySelector('[data-preview]').innerHTML =
          `<h3>${h(story.title)}</h3><p>${h([story.anonymous ? 'Anônimo' : story.author, story.city, story.state].filter(Boolean).join(' · '))}</p><p>${h(story.categories.join(' · '))}</p><p class="community-text">${h(story.body)}</p><label class="check"><input type="checkbox"> Revisei o texto e a privacidade dos envolvidos. Autorizo publicar o conteúdo acima.</label>${btn('approve', 'Aprovar e publicar', id)}`;
        return;
      }
      if (op === 'approve' || op === 'reject') {
        const data = { action: op };
        if (op === 'approve') {
          if (
            !key ||
            !previews.has(id) ||
            !b.closest('[data-preview]').querySelector('input').checked
          )
            throw Error('Confirme a revisão antes de publicar.');
          if (!confirm('Publicar este relato para todos os visitantes?')) return;
          data.story = previews.get(id);
        } else {
          const note = prompt('Motivo opcional visível ao autor. Confirme para recusar o relato.');
          if (note === null) return;
          data.note = note.slice(0, 500);
        }
        await request('/community/submissions/' + id + '/review', data);
      }
      if (root.isConnected) await render();
    } catch (err) {
      toast(err.message);
    } finally {
      b.disabled = false;
    }
  });
}
