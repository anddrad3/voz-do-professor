import { h, toast } from '../ui.js';
import { inboxView, mountReader } from './moderation-reader.js';
import './community.css';
let queueRows = [],
  status = 'pending',
  membersPage = 1,
  queuePage = 1,
  generation = 0;
const date = (n) => h(new Date(n).toLocaleString('pt-BR'));
const btn = (op, label, value = '', disabled = false) =>
  `<button type="button" class="button small" data-op="${op}" data-value="${h(value)}" ${disabled ? 'disabled' : ''}>${h(label)}</button>`;
const pages = (name, n, more) =>
  `<div class="form-actions">${btn(name, 'Anterior', n - 1, n === 1)}<span>Página ${n}</span>${btn(name, 'Próxima', n + 1, !more)}</div>`;
export function resetCommunity() {
  queueRows = [];
  status = 'pending';
  membersPage = queuePage = 1;
  generation++;
}
export async function communityPage(request) {
  const [users, rows] = await Promise.all([
    request('/community/members?page=' + membersPage),
    request('/community/submissions?status=' + status + '&page=' + queuePage),
  ]);
  queueRows = rows;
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
 <article class="card">${inboxView(rows, status)}${pages('queue', queuePage, rows.length > 50)}</article>
 <article class="card"><h2>Contas da comunidade</h2><p>Bloquear encerra todas as sessões dessa conta e impede novos acessos. O bloqueio preserva publicações e dados privados. Para excluir um perfil, bloqueie a conta primeiro.</p>
 ${users.items.map((u) => `<div class="community-row section-title"><div><strong>${h(u.username)}</strong><p class="muted">${date(u.created_at)} · ${u.status === 'active' ? 'Ativa' : 'Bloqueada'} · Segundo fator ${u.mfa ? 'ativo' : 'inativo'}</p></div>${btn(u.status === 'active' ? 'block' : 'unblock', u.status === 'active' ? 'Bloquear' : 'Reativar', u.id)}${u.status === 'blocked' ? btn('remove-member', 'Excluir perfil', u.id) : ''}</div>`).join('') || 'Nenhuma conta cadastrada.'}${pages('members', membersPage, membersPage * 40 < users.total)}</article></section>`;
}
export function mountCommunity(request, render) {
  const root = document.querySelector('[data-community]');
  if (!root) return;
  const epoch = ++generation,
    alive = () => root.isConnected && epoch === generation;
  mountReader(root, queueRows, request, render, alive);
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
      if (root.isConnected) await render();
    } catch (err) {
      toast(err.message);
    } finally {
      b.disabled = false;
    }
  });
}
