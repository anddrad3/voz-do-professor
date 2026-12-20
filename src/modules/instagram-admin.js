import { phoneShell } from './instagram-phone.js';
import { h, empty, notice, external, field, select } from '../ui.js';
const names = {
  identified: 'Identificado',
  preparing: 'Preparando mídia',
  review: 'Revisão necessária',
  scheduled: 'Agendado',
  publishing: 'Enviando',
  published: 'Publicado',
  failed: 'Falha',
  uncertain: 'Envio sem confirmação',
  'confirmed-unresolved': 'Publicação confirmada; conferir ID',
  'export-ready': 'Pronto para baixar',
};
export async function instagramPanel(request, page = 1) {
  const data = await request('/instagram?page=' + page),
    s = data.state;
  const controls = `<details class="card"><summary>Horários e identidade do perfil</summary><form data-form="ig-settings" class="stack"><div class="form-grid">${field('startHour', 'Início (hora de Brasília)', s.startHour, 'number', 'min="10" max="22" required')}${field('endHour', 'Fim da janela', s.endHour, 'number', 'min="11" max="23" required')}${field('intervalMinutes', 'Intervalo em minutos', s.intervalMinutes, 'number', 'min="15" max="180" required')}</div><button class="button" type="submit">Salvar horários</button></form><h3>Identidade preparada para o perfil</h3><p>Nome: Voz do Professor | Notícias</p><p>📚 Informação para quem ensina.<br>📰 Notícias, direitos e legislação.<br>🎓 Concursos e atualizações da educação.<br>👇 Acesse nosso portal.</p><p>Adicione o endereço do portal ao campo de link externo em Editar perfil no Instagram.</p><a class="button" href="${import.meta.env.BASE_URL}instagram-profile.jpg" download>Baixar foto do perfil</a><p class="muted">Metas de comunidade: 10 mil, 30 mil e 100 mil seguidores. São objetivos, nunca garantias ou medições.</p></details>`;
  const credentialNames = {
    missing: 'Aguardando conexão',
    invalid: 'Arquivo de conexão inválido',
    expired: 'Autorização vencida: reconecte a conta',
    revoked: 'Autorização revogada: reconecte a conta',
    'refresh-failed': 'Renovação pendente; nova tentativa automática',
    valid: 'Autorização válida',
    external: 'Token externo sem renovação automática',
  };
  const credentialView = s.credentials
    ? `<article class="card"><h2>Autorização da conta</h2><p>${h(credentialNames[s.credentials.state] || 'Aguardando confirmação')}</p>${s.credentials.expiresAt ? `<p>Validade: ${h(new Date(s.credentials.expiresAt).toLocaleString('pt-BR'))}</p>` : ''}<p>${s.credentials.mode === 'unified' ? 'Login unificado: a validade segue a configuração autorizada na Meta. Uma revogação interrompe as chamadas e exige reconectar a conta.' : s.credentials.managed ? 'Renovação automática nos últimos sete dias da validade. Se a Meta revogar a permissão ou o token vencer, será necessário reconectar.' : 'A renovação automática ficará disponível após concluir a conexão privada.'}</p>${s.credentials.lastRefreshedAt ? `<p>Última renovação: ${h(new Date(s.credentials.lastRefreshedAt).toLocaleString('pt-BR'))}</p>` : ''}</article>`
    : '';
  const metrics = s.metrics;
  const metricsView = metrics?.available
    ? `<article class="card"><h2>Métricas oficiais · ${h(metrics.day)}</h2><div class="metric-grid"><div class="metric"><strong>${metrics.followers ?? 'Indisponível'}</strong><span>Seguidores</span></div><div class="metric"><strong>${metrics.growth ?? 'Sem comparação'}</strong><span>Variação desde a medição anterior</span></div></div><div class="table-wrap"><table><thead><tr><th>Categoria / horário (Brasília)</th><th>Posts</th><th>Visualizações</th><th>Compartilhamentos</th><th>Salvamentos</th></tr></thead><tbody>${metrics.groups.map((g) => `<tr><td>${h(g.label)}</td><td>${g.posts}</td><td>${g.views ?? 'Indisponível'}</td><td>${g.shares ?? 'Indisponível'}</td><td>${g.saved ?? 'Indisponível'}</td></tr>`).join('')}</tbody></table></div><p>Dados agregados dos posts consultados; não demonstram causa de ganho de seguidores. Entradas atribuídas ao Instagram aparecem nas estatísticas do portal; não são a mesma métrica que cliques da Meta.</p></article>`
    : '';
  return (
    phoneShell() +
    metricsView +
    `<article class="card"><h2>Reels com trilha</h2><p>${s.reels?.enabled ? 'Ativos: até um Reel novo por dia, com três imagens distintas, texto e a trilha The Measured Truth. Duração: 24 segundos, sem narração e sem IA adicional. Com menos de três fotos, só pode sair uma foto autorizada. Sem foto, o item vai para revisão.' : 'Geração de Reels ainda não configurada no servidor.'}</p><p>Vídeos locais ficam disponíveis por até 30 dias, dentro do limite de armazenamento. Os posts no Instagram permanecem.</p></article>` +
    credentialView +
    controls +
    `<article class="card"><div class="meta">@voz.professor · Sem IA adicional</div><h2>Instagram Automático</h2><p>${s.configured ? 'Credencial configurada; a ativação confere a conta e suas permissões.' : 'Conta de Criador informada pelo proprietário. Falta o cadastro no Meta for Developers e a autorização do aplicativo para publicar.'}</p><p>Estado: <strong>${s.enabled ? (s.mode === 'api' ? 'Publicação automática ativa' : 'Preparação para exportar ativa') : 'Desativado'}</strong>. Início da janela: ${s.startHour}h, após a rotina editorial das 08h; processamento até ${s.endHour}h (Brasília). Excedentes continuam na fila.</p><p>${s.activatedAt ? `Marco inicial: ${h(s.activatedAt)} · ${s.historical} registros anteriores protegidos.` : 'Ainda sem marco de ativação. Nenhuma publicação histórica será preparada.'}</p><div class="form-actions"><button class="button" data-action="ig-export">Preparar somente publicações futuras para download</button><button class="button primary" data-action="ig-api" ${s.configured ? '' : 'disabled'}>Ativar API oficial</button><button class="button" data-action="ig-pause" ${s.enabled ? '' : 'disabled'}>Pausar</button><button class="button" data-action="ig-check">Verificar fila</button><button class="button" data-action="refresh">Atualizar</button></div>${external('https://developers.facebook.com/documentation/instagram-platform/instagram-api-with-instagram-login', 'Requisitos oficiais da Meta')}</article><div class="metric-grid">${s.counts?.map((x) => `<article class="card metric"><strong>${x.total}</strong><span>${h(names[x.status] || x.status)}</span></article>`).join('') || ''}</div><article class="card"><h2>Alcance e seguidores</h2><p>${h(s.metrics?.reason || 'Métricas oficiais ainda indisponíveis.')}</p><p>Não mostramos zero como se fosse uma medição. Sem acesso oficial, não é possível medir alcance, crescimento ou melhores horários.</p></article><div class="section-title"><h2>Fila de publicações</h2><span>${data.total} itens</span></div><div class="grid instagram-grid" id="instagram-queue-results">${data.queue.map((q) => `<article class="card"><div class="meta">${h(names[q.status] || q.status)}</div><h3>${h(q.payload.title)}</h3>${q.asset ? `<img class="instagram-preview" src="${import.meta.env.BASE_URL}api/admin/instagram/${q.id}/image" width="1080" height="1350" loading="lazy" alt="Prévia da publicação vertical"/>` : ''}<p>${h(q.error || '')}</p><p class="small-text">${h(q.updated_at)} · ${q.attempts} tentativas</p>${q.caption ? `<details><summary>Legenda pronta</summary><textarea rows="8" readonly aria-label="Legenda de ${h(q.payload.title)}">${h(q.caption)}</textarea><p>Selecione o texto para copiar. A fonte original faz parte da legenda.</p></details>` : ''}<div class="form-actions">${q.asset ? `<a class="button" href="${import.meta.env.BASE_URL}api/admin/instagram/${q.id}/image" download>Baixar JPEG</a>${q.asset.endsWith('.mp4') ? `<a class="button" href="${import.meta.env.BASE_URL}api/admin/instagram/${q.id}/video?download=1" download>Baixar Reel MP4</a>` : ''}` : ''}${q.permalink ? external(q.permalink, 'Ver publicação') : ''}${['review', 'failed'].includes(q.status) && !q.asset && !q.container_id ? `<button class="button" data-action="ig-retry" data-id="${q.id}">Reverificar</button>` : ''}</div></article>`).join('') || empty('Aguardando novas publicações', 'O acervo anterior à ativação nunca entra nesta fila.')} </div>${data.total > 24 ? `<nav class="pagination"><button class="button" data-action="ig-page" data-page="${page - 1}" ${page <= 1 ? 'disabled' : ''}>Anterior</button><span>Página ${page}</span><button class="button" data-action="ig-page" data-page="${page + 1}" ${page * 24 >= data.total ? 'disabled' : ''}>Próxima</button></nav>` : ''}<details class="card"><summary>Eventos recentes</summary>${data.events.map((e) => `<p><time>${h(e.at)}</time> · ${h(e.action)} ${h(e.detail)}</p>`).join('') || '<p>Nenhum evento registrado.</p>'}</details>`
  );
}
