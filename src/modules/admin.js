import { mountInstagramPhone, stopInstagramPhone } from './instagram-phone.js';
import { STORY_CATEGORIES } from '../../shared/story-categories.js';
import { photoField, editedPhoto, installPhotoEditor } from './photo-editor.js';
import '../styles.css';
import '../redesign.css';
import { applyTheme, resolvedTheme } from './theme.js';
import { swarmPreferences } from './visual-effects/agentic-build.js';
import { releaseCard } from './release-view.js';
import { instagramPanel } from './instagram-admin.js';
import { createIdleGuard } from './admin-idle.js';
import { IDLE_MINUTES } from '../../shared/admin-session.js';
import { communityPage, mountCommunity, resetCommunity } from './community-admin.js';
let adminExpanded = false;
let instagramPage = 1,
  releaseState = null;
import {
  h,
  recordImage,
  heading,
  field,
  textarea,
  check,
  select,
  notice,
  toast,
  refreshIcons,
  dialog,
  confirmAction,
  empty,
  external,
  icon,
} from '../ui.js';
import { avatar } from './personalization.js';
import { installMotion, animateContent, leaveContent } from './motion.js';
import { enhanceNavigation } from './navigation.js';
import { FEATURES, FEATURE_HELP } from '../../shared/features.js';
let session = null,
  secondFactorRequired = false,
  csrf = null,
  tab = 'dashboard',
  items = [],
  editing = null,
  config = null,
  owner = null;
let dashboardTimer;
let logoutMessage = '';
function clearSession(message = '') {
  resetCommunity();
  idleGuard.stop(true);
  session = csrf = owner = config = editing = releaseState = null;
  items = [];
  logoutMessage = message;
  document.querySelector('#dialog')?.close();
  document.querySelector('#dialog-content').replaceChildren();
  document.querySelector('.admin-mobile-nav')?.remove();
  void render();
}
const idleGuard = createIdleGuard({
  ping: () => request('/auth/activity', {}),
  expire: () => {
    const logout = request('/auth/logout', {}).catch(() => {});
    clearSession('Sua sessão foi encerrada por inatividade. Entre novamente para continuar.');
    return logout;
  },
});
async function request(path, body, method = 'POST') {
  const startedSession = session;
  const r = await fetch(`${import.meta.env.BASE_URL}api/admin${path}`, {
    method: body === undefined ? 'GET' : method,
    headers: { 'Content-Type': 'application/json', ...(csrf ? { 'X-CSRF-Token': csrf } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  let value;
  try {
    value = await r.json();
  } catch {
    throw new Error('Painel indisponível. Confira sua conexão e tente novamente.');
  }
  if (value?.code === 'SESSION_EXPIRED' && session)
    clearSession('Sua sessão expirou. Entre novamente para continuar.');
  if (!r.ok) throw new Error(value.error || 'Operação recusada.');
  if (startedSession && startedSession !== session) throw new Error('Sessão encerrada.');
  return value;
}
const tabs = [
  ['dashboard', 'Visão geral'],
  ['story', 'Relatos'],
  ['community', 'Comunidade'],
  ['discussion', 'Comentários'],
  ['features', 'Ferramentas'],
  ['automation', 'Automação'],
  ['instagram', 'Instagram Automático'],
  ['changelog', 'Versões e mudanças'],
  ['content', 'Notícias e direitos'],
  ['opportunity', 'Oportunidades'],
  ['profile', 'Meu perfil'],
];
document.body.classList.add('owner-app');
function mobileAdminNav() {
  const links = [
    ['dashboard', 'Visão geral', 'house'],
    ['story', 'Relatos', 'messages-square'],
    ['instagram', 'Instagram', 'newspaper'],
    ['features', 'Ferramentas', 'settings-2'],
  ];
  const extra = tabs.filter(([key]) => !links.some(([k]) => k === key));
  return `<nav class="admin-mobile-nav" aria-label="Navegação da gestão no celular"><div class="admin-nav-extra" ${adminExpanded ? '' : 'hidden'}>${extra.map(([key, label]) => `<button data-action="tab" data-tab="${key}" class="${tab === key ? 'active' : ''}">${icon(key === 'profile' ? 'user-round' : key === 'changelog' ? 'clock' : 'layout-grid')}<span>${h(label)}</span></button>`).join('')}</div><div class="admin-nav-main">${links.map(([key, label, symbol]) => `<button data-action="tab" data-tab="${key}" class="${tab === key ? 'active' : ''}" ${tab === key ? 'aria-current="page"' : ''}>${icon(symbol)}<span>${label}</span></button>`).join('')}<button data-action="admin-more" aria-expanded="${adminExpanded}" aria-label="${adminExpanded ? 'Fechar áreas da gestão' : 'Mais áreas da gestão'}">${icon(adminExpanded ? 'x' : 'layout-grid')}<span>${adminExpanded ? 'Fechar' : 'Mais'}</span></button></div></nav>`;
}
function editor(kind, r = {}) {
  if (kind === 'story')
    return `<article class="card"><h2>${r.id ? 'Editar' : 'Adicionar'} relato autorizado</h2>${notice('Copie apenas o texto que será público. Não cadastre e-mail, PDF recebido ou contato do professor. O nome é opcional; marque anônimo quando solicitado.')}<form data-form="story" class="stack">${field('title', 'Título', r.title || '', 'text', 'required maxlength="240"')}${textarea('body', 'Relato público', r.body || '', 'required maxlength="12000"')}<fieldset><legend>Categorias do relato · escolha até 5</legend><p class="muted">Classificação editorial do conteúdo autorizado; não é diagnóstico do autor.</p><div class="story-category-picker">${STORY_CATEGORIES.map((c) => `<label><input type="checkbox" name="categories" value="${h(c)}" ${(r.categories || []).includes(c) ? 'checked' : ''}>${h(c)}</label>`).join('')}</div></fieldset>${field('author', 'Nome público (opcional)', r.author || '')}${check('anonymous', 'Publicar como anônimo', r.anonymous !== false)}${check('consent', 'Recebi autorização explícita para publicar este relato', r.consent === true)}<div class="form-actions"><button class="button primary">Salvar rascunho</button><button type="button" class="button" data-action="cancel">Cancelar</button></div></form></article>`;
  const data = Object.fromEntries(
    Object.entries(r).filter(
      ([key]) =>
        ![
          'id',
          'kind',
          'status',
          'reviewer',
          'reviewedAt',
          'updatedAt',
          'firstPublishedAt',
          'revision',
          'views',
          'demo',
        ].includes(key),
    ),
  );
  return `<article class="card"><h2>Editar registro</h2><p>As notícias, vagas e instituições são atualizadas automaticamente. Este editor serve para correções excepcionais.</p><form data-form="record" class="stack">${textarea('json', 'Dados públicos (JSON)', JSON.stringify(data, null, 2), 'required rows="18"')}<button class="button primary">Salvar rascunho</button><button type="button" class="button" data-action="cancel">Cancelar</button></form></article>`;
}
async function render({ scrollTarget } = {}) {
  clearInterval(dashboardTimer);
  stopInstagramPhone();
  const main = document.querySelector('#main');
  const head = document.querySelector('.page-head');
  let themeButton = document.querySelector('#admin-theme-toggle');
  if (!themeButton) {
    themeButton = document.createElement('button');
    themeButton.id = 'admin-theme-toggle';
    themeButton.className = 'icon-button';
    themeButton.dataset.action = 'admin-theme';
    head.append(themeButton);
  }
  const dark = resolvedTheme() === 'dark';
  themeButton.innerHTML = icon(dark ? 'sun' : 'moon');
  themeButton.setAttribute('aria-label', dark ? 'Ativar modo claro' : 'Ativar modo escuro');
  refreshIcons();
  if (!session) {
    main.innerHTML = `<article class="card reading"><h2>Acesso do proprietário</h2>${logoutMessage ? notice(logoutMessage) : ''}<p>${secondFactorRequired ? 'Entre com sua senha e o código de seis dígitos do aplicativo autenticador.' : 'Entre com sua senha de proprietário.'}</p><form data-form="login" class="stack">${field('password', 'Senha do painel', '', 'password', 'required autocomplete="current-password"')}${secondFactorRequired ? field('code', 'Código do autenticador ou de recuperação', '', 'text', 'required autocomplete="one-time-code" autocapitalize="off" spellcheck="false" maxlength="64"') + '<p class="muted">Sem acesso ao autenticador? Use um dos códigos de recuperação que você guardou. Cada código de recuperação funciona uma única vez.</p>' : ''}<button class="button primary">Entrar no painel</button></form></article>`;
    animateContent(main);
    return;
  }
  owner = await request('/profile');
  idleGuard.configure(owner.idleMinutes);
  releaseState = await request('/changelog');
  let body = '';
  if (tab === 'dashboard') {
    const d = await request('/dashboard');
    const count = (kind) =>
      d.records
        .filter((r) => r.kind === kind && r.status === 'published')
        .reduce((n, r) => n + r.total, 0);
    body = `<div class="dashboard-greeting"><div class="meta">Painel de Gestão</div><h1>Seu projeto, em perspectiva.</h1><p>Acompanhe o que está publicado, os limites de IA e as próximas atualizações.</p></div><div class="metric-grid">${[
      [count('content'), 'Notícias e direitos'],
      [d.views.total, 'Visualizações do portal'],
      [count('story'), 'Relatos publicados'],
      [count('opportunity'), 'Oportunidades no catálogo'],
      [
        'R$ ' + Number(d.ai?.spending?.monthly?.estimatedBrl || 0).toFixed(2),
        'Reserva utilizada neste mês',
      ],
    ]
      .map(
        ([v, l]) =>
          `<article class="card metric"><strong>${h(v)}</strong><span>${h(l)}</span></article>`,
      )
      .join(
        '',
      )}</div><div class="grid"><article class="card"><div class="meta">Rotina editorial</div><h2>Informação, todos os dias.</h2><p>Atualização prevista às 08h, horário de Brasília.</p><p>Última execução: ${h(d.latest?.day || 'Ainda não registrada')} · ${h(d.latest?.status || 'Aguardando')}</p><button class="button" data-action="tab" data-tab="automation">Acompanhar automação</button></article><article class="card"><div class="meta">Instagram</div><h2>Uma nova voz, com referência.</h2><p>${d.instagram?.configured ? 'Integração configurada. Confira o estado da fila.' : 'API oficial aguardando cadastro e autorização no Meta for Developers. Nenhuma publicação histórica será enviada.'}</p><button class="button" data-action="tab" data-tab="instagram">Abrir Instagram Automático</button></article></div><article class="card"><h2>Backup de recuperação cifrado</h2><p>${d.encryptedBackup?.status === 'ok' ? 'Última cópia concluída: ' + h(new Date(d.encryptedBackup.at).toLocaleString('pt-BR')) : d.encryptedBackup?.status === 'failed' ? 'A última cópia falhou. Verifique a hospedagem.' : 'Aguardando a primeira cópia.'}</p><p class="muted">X25519 + AES-256-GCM. Recuperação exige a chave privada guardada fora da hospedagem; a cópia não inclui fotos ou arquivos de configuração.</p></article><article class="card" id="admin-live-views"><h2>Visualizações do portal</h2><strong data-total>${d.views.total}</strong><p>Atualiza a cada 15 segundos. Conta páginas vistas, não pessoas únicas. Desde ${h(d.views.since || 'o primeiro acesso registrado')}.</p></article>${releaseCard(d.release, typeof __BUILD_INFO__ === 'undefined' ? null : __BUILD_INFO__)}`;
  } else if (tab === 'discussion') {
    const { items } = await request('/discussion');
    body =
      `<h2>Comentários</h2><p>Apenas textos aprovados ficam visíveis. Confira ofensas, acusações, dados pessoais e contexto antes de publicar.</p>` +
      (items
        .map(
          (item) =>
            `<article class="card"><strong>${h(item.title)}</strong><p>${h(item.body)}</p><div class="actions">${item.status === 'pending' ? `<button class="button primary" data-discussion="approved" data-id="${h(item.id)}">Aprovar</button>` : 'Publicado'}<button class="button" data-discussion="remove" data-id="${h(item.id)}">Remover</button></div></article>`,
        )
        .join('') || empty('Nenhum comentário'));
  } else if (tab === 'community') {
    body = await communityPage(request);
  } else if (tab === 'instagram') {
    body = await instagramPanel(request, instagramPage);
  } else if (tab === 'profile') {
    body = `<article class="card reading"><h2>Perfil do proprietário</h2><p>O nome de exibição e a foto são guardados no servidor privado e acompanham seu acesso em outros dispositivos. Eles não alteram sua senha, o autenticador ou os créditos públicos do projeto.</p><form data-form="owner-profile" class="stack">${field('name', 'Nome de exibição', owner.name, 'text', 'required maxlength="60"')}${photoField(owner.avatar)}${check('removeAvatar', 'Remover foto', false)}${select(
      'idleMinutes',
      'Sair após ficar sem atividade',
      IDLE_MINUTES.map((n) => [n, n + ' minutos' + (n === 15 ? ' (padrão)' : '')]),
      owner.idleMinutes,
      false,
    )}<p class="muted">A sessão é encerrada no navegador e no servidor. Consultas automáticas não prolongam seu acesso. O limite máximo de cada login continua em 8 horas.</p><button class="button primary">Salvar perfil no servidor</button></form></article>`;
  } else if (tab === 'changelog') {
    const release = releaseState;
    body = `<div class="publication-thread admin-release-thread"><article class="card accent-block"><div class="meta">Sua plataforma</div><h2>Versão ${h(release.version)}</h2><p>Esta é a versão do programa em execução. O modelo de IA e seu estado de ativação aparecem em Automação.</p><p>${release.commit ? external('https://github.com/anddrad3/voz-do-professor/commit/' + release.commit, 'Código desta publicação: ' + release.commit.slice(0, 7)) : 'Compilação local sem identificação de commit.'}</p></article>${release.history.map((v) => `<article class="card thread-reply"><div class="meta">${h(v.date)} · ${h(v.status)}</div><h2>${h(v.version)} · ${h(v.title)}</h2><ul>${v.changes.map((c) => `<li>${h(c)}</li>`).join('')}</ul><div class="form-actions">${v.commits.map((c) => external('https://github.com/anddrad3/voz-do-professor/commit/' + c, 'Ver alteração ' + c)).join('')}</div></article>`).join('')}</div><p class="muted">Os nomes de versão organizam retrospectivamente os marcos reais do GitHub; não representam tags antigas do repositório.</p>`;
    body += `<section class="card requirements-panel"><h2>Os ${release.requirements.length} requisitos do projeto original</h2><p>A matriz preserva o escopo inicial do PDF e explica as adaptações posteriores. Requisitos suspensos ou sem coleta online não são apresentados como funcionalidades completas.</p>${external('https://github.com/anddrad3/voz-do-professor/blob/main/docs/requisitos.md', 'Abrir a matriz original no GitHub')}<div class="stack">${release.requirements
      .map(
        (r) =>
          `<details><summary><strong>${h(r.id)} · ${h(r.title)}</strong> <span class="tag">${h(r.status)}</span></summary><p>${h(r.current)}</p><p class="muted"><strong>Mapeamento original:</strong> ${h(r.implementation)}</p><p class="muted"><strong>Referência de verificação original:</strong> ${h(r.verification)}</p><div class="form-actions">${r.files
            .split('; ')
            .map((f) => external('https://github.com/anddrad3/voz-do-professor/blob/main/' + f, f))
            .join('')}</div></details>`,
      )
      .join('')}</div></section>`;
    body =
      releaseCard(release, typeof __BUILD_INFO__ === 'undefined' ? null : __BUILD_INFO__) +
      `<article class="card"><h2>Recuperação</h2><p>${release.previous?.version ? `Versão anterior registrada: ${h(release.previous.version)}. Restauração exige avaliação do banco e troca controlada do release.` : 'Sem versão anterior registrada neste manifesto.'}</p><p>Nenhum rollback de banco é feito automaticamente.</p></article>` +
      body;
  } else if (tab === 'features') {
    config = await request('/settings');
    body = `<article class="card"><h2>Ferramentas disponíveis no site</h2><p>Desativar todas deixa o conteúdo e as ferramentas vazios, mantendo somente o cabeçalho. Os dados públicos permanecem guardados para reativação.</p><div class="form-actions"><button class="button" data-action="disable-all">Desabilitar todas</button><button class="button primary" data-action="enable-all">Habilitar todas</button></div>${[
      ...new Set(Object.values(FEATURE_HELP).map((v) => v[0])),
    ]
      .map(
        (group) =>
          `<section class="feature-group"><h3>${h(group)}</h3>${Object.entries(FEATURES)
            .filter(
              ([key]) =>
                !['academic', 'archive', 'knowledge'].includes(key) &&
                FEATURE_HELP[key][0] === group,
            )
            .map(
              ([key, label]) =>
                `<div class="feature-row"><label class="tool-switch"><span class="feature-label">${h(label)}</span><span class="feature-control"><span class="feature-state" aria-hidden="true"><span class="state-on">Ativada</span><span class="state-off">Desativada</span></span><span class="feature-toggle"><input type="checkbox" role="switch" aria-label="${h(label)}" aria-describedby="feature-help-${key}" data-feature="${key}" ${config.features[key] ? 'checked' : ''}><span class="feature-track" aria-hidden="true"><span class="feature-thumb"></span></span></span></span></label><details><summary>O que este controle altera</summary><p id="feature-help-${key}">${h(FEATURE_HELP[key][1])}</p></details></div>`,
            )
            .join('')}</section>`,
      )
      .join('')}</article>`;
  } else if (tab === 'automation') {
    const data = await request('/automation');
    const ai = data.ai;
    const costs = await request('/costs');
    body = `<article class="card accent-block"><h2>${ai?.enabled ? 'IA ativada' : 'IA aguardando ativação'}</h2><p>Plano: ${ai?.billingMode === 'paid' ? 'API paga com limite de uso' : 'Gratuito'}. Busca individual: ${ai?.interactiveEnabled ? 'habilitada' : 'aguardando ativação'}.</p><p>Modelo: ${h(ai?.model || 'Não configurado')}</p><p>Uso deste portal: ${h(ai?.used || 0)} de ${h(ai?.limit || 0)} chamadas no período; ${h(ai?.reservedForDaily || 0)} reservadas para o catálogo. Cada conexão pode fazer ${h(ai?.perConnection || 0)} consultas em 24 horas; até ${h(ai?.perMinute || 0)} por minuto no site.</p><p>Reserva mensal estimada: R$ ${Number(ai?.spending?.monthly?.estimatedBrl || 0).toFixed(2)} de R$ ${Number(ai?.spending?.monthly?.budgetBrl || 0).toFixed(2)}. Histórico acumulado: US$ ${Number(ai?.spending?.estimatedUsd || 0).toFixed(3)}.${ai?.spending?.budgetPeriod === 'monthly' ? '' : ` Teto adicional acumulado: US$ ${Number(ai?.spending?.budgetUsd || 0).toFixed(2)}.`} Não é a fatura: inclui buscas que podem estar na franquia e US$ ${Number(ai?.spending?.uncertainUsd || 0).toFixed(3)} reservados para chamadas pendentes ou sem medição.</p><p>${h(ai?.spending?.inputTokens || 0)} tokens de entrada · ${h(ai?.spending?.outputTokens || 0)} de saída e raciocínio · ${h(ai?.spending?.searchQueries || 0)} buscas contabilizadas. ${ai?.spending?.budgetPeriod === 'monthly' ? 'A reserva mensal reinicia no primeiro dia do mês, no horário de Brasília; isso não recarrega créditos no Google.' : 'O teto acumulado não renova mensalmente.'}</p><p>${ai?.ownerPaused ? 'Consultas pausadas pelo proprietário.' : 'Controle de consultas ativo.'}</p><p>Atualização diária às 08h00, horário de Brasília. O limite conta também falhas e tentativas em andamento, usa janela de 24 horas e respeita o dia do provedor.</p>${ai?.pausedUntil > Date.now() ? '<p>A IA está pausada após uma recusa do provedor. Não há repetição automática nem troca para plano pago.</p>' : ''}</article><div class="form-actions"><button class="button" data-action="ai-pause" data-paused="${!ai?.ownerPaused}">${ai?.ownerPaused ? 'Retomar IA' : 'Pausar IA'}</button><button class="button primary" data-action="sync">Verificar atualização diária</button><button class="button" data-action="refresh">Atualizar estado</button></div>${notice('O botão inicia a rotina após as 08h. Falhas e ausência de novidades permitem até três verificações diárias, separadas por três horas; uma execução concluída não é repetida. Fontes públicas alimentam o catálogo; a busca Google é usada somente nas consultas individuais. A chave nunca aparece no painel. Falhas preservam o catálogo anterior.')}<div class="grid">${data.sources.map((s) => `<article class="card"><h3>${h(s.name)}</h3>${external(s.terms, 'Fonte / condições de uso')}</article>`).join('')}</div><h2>Atualizações diárias</h2><div class="stack">${(data.daily || []).map((j) => `<article class="card"><h3>${h(j.day)} · ${h(j.status)}</h3><p>${h(j.started_at)}</p><pre>${h(j.summary)}</pre></article>`).join('') || empty('Aguardando primeira atualização com IA')}</div><details><summary>Execuções da versão anterior</summary>${data.jobs.map((j) => `<p>${h(j.source)} · ${h(j.started_at)} · ${h(j.status)}</p>`).join('')}</details>`;
    body += `<article class="card"><h2>Consumo por dia e funcionalidade</h2><p>${h(costs.scope)} Instagram: US$ 0 em IA adicional, por geração local.</p><div class="table-wrap"><table><thead><tr><th>Dia</th><th>Uso / modelo</th><th>Chamadas</th><th>Tokens entrada / saída</th><th>Estimativa USD</th></tr></thead><tbody>${costs.rows.map((r) => `<tr><td>${h(r.day)}</td><td>${h(r.purpose)} · ${h(r.model || 'Modelo não registrado em versões antigas')}</td><td>${r.calls}</td><td>${r.input} / ${r.output}</td><td>${r.usd.toFixed(4)}</td></tr>`).join('')}</tbody></table></div></article>`;
  } else {
    items = await request('/records/' + tab);
    if (editing !== null) body = editor(tab, items.find((r) => r.id === editing) || {});
    else
      body = `<div class="section-title"><h2>${h(tabs.find((t) => t[0] === tab)[1])}</h2>${tab === 'story' ? '<button class="button primary" data-action="new">Adicionar relato</button>' : ''}</div><div class="stack">${items.map((r) => `<article class="card"><div class="meta">${h(r.status)} · ${r.views} visualizações · ${r.automatic ? 'Automático' : h(r.author || 'Anônimo / curadoria')}</div><h3>${h(r.title)}</h3>${recordImage(r, { privateMedia: true })}<p>${h((r.body || '').slice(0, 300))}</p><div class="form-actions"><button class="button small" data-action="edit" data-id="${h(r.id)}">Editar</button>${r.status !== 'published' ? `<button class="button small primary" data-action="publish" data-id="${h(r.id)}">Revisar e publicar</button>` : `<button class="button small" data-action="archive" data-id="${h(r.id)}">Retirar do site</button>`}${tab === 'story' ? `<button class="button small danger" data-action="delete-story" data-id="${h(r.id)}">Excluir relato</button>` : ''}</div></article>`).join('') || empty('Nenhum registro nesta área')}</div>`;
  }
  if (tab === 'profile') {
    const motion = swarmPreferences();
    body += `<article class="card"><h2>Efeitos visuais deste dispositivo</h2><p>Cursores decorativos montam o conteúdo existente. Esc mostra tudo imediatamente. Não usam IA nem registram movimentos.</p><label>Disparo<select data-swarm-option="mode">${[
      ['scroll', 'Ao rolar'],
      ['first-screen', 'Primeira tela'],
      ['whole-page', 'Página inteira'],
    ]
      .map(
        ([key, label]) =>
          `<option value="${key}" ${(motion.mode || 'scroll') === key ? 'selected' : ''}>${label}</option>`,
      )
      .join(
        '',
      )}</select></label><label>Equipe<select data-swarm-option="preset"><option value="multiplayer" ${motion.preset !== 'solo' ? 'selected' : ''}>Multiplayer</option><option value="solo" ${motion.preset === 'solo' ? 'selected' : ''}>Solo</option></select></label><label><input type="checkbox" data-swarm-option="deconstruct" ${motion.deconstruct !== false ? 'checked' : ''}>Reconstruir blocos ao rolar para baixo e para cima</label><label><input type="checkbox" data-swarm-option="disabled" ${motion.disabled ? 'checked' : ''}>Desativar construção visual</label><button class="cs-replay" data-swarm-replay type="button">↻ Rever construção</button></article>`;
  }
  await leaveContent(main);
  if (tab === 'automation')
    body =
      `<article class="card"><div class="meta">Orçamento deste portal</div><h2>Até R$ 25 por mês</h2><p>Reserva contábil atual: R$ ${Number((await request('/automation')).ai?.spending?.monthly?.estimatedBrl || 0).toFixed(2)}. Conversão interna conservadora de R$ 8 por US$ 1; não é cotação nem fatura. Chamadas são reservadas antes do envio.</p><p>O proprietário autorizou o orçamento mensal de R$ 25 para a IA do portal. O Instagram reutiliza o conteúdo e não faz chamadas adicionais de IA. Outros projetos e a cobrança efetiva do Google não são medidos por este portal. Quantidade de buscas, câmbio e tributos podem diferir da estimativa; mantenha os controles do provedor.</p></article>` +
      body;
  main.innerHTML = `<div class="admin-topline"><div class="personal-greeting">${avatar(owner.avatar)}<strong>${h(owner.name)}</strong></div><button class="button" data-action="logout">Sair</button></div><div class="admin-layout"><nav class="admin-sidebar" aria-label="Gestão">${tabs.map(([key, label]) => `<button class="chip ${tab === key ? 'active' : ''}" ${tab === key ? 'aria-current="page"' : ''} data-action="tab" data-tab="${key}">${label}</button>`).join('')}</nav><section class="admin-content">${body}<footer class="admin-version-footer"><span>Voz do Professor ${h(releaseState.version || 'Build não identificada')}</span><span>${h(releaseState.environment)} · ${h(releaseState.deployedAt || 'Implantação não registrada')}</span></footer></section></div>`;
  refreshIcons();
  if (session && tab === 'dashboard')
    dashboardTimer = setInterval(async () => {
      if (document.hidden) return;
      try {
        const d = await request('/views');
        const target = document.querySelector('#admin-live-views [data-total]');
        if (target) target.textContent = d.total.toLocaleString('pt-BR');
      } catch {}
    }, 15000);
  if (tab === 'profile') {
    const link = await request('/classroom-link');
    main.insertAdjacentHTML(
      'beforeend',
      `<article class="card"><h2>Minha Sala de Aula</h2><p>Vincule o identificador exato da sua conta do portal. Só ela verá a gestão na sala. O login de proprietário e o autenticador continuam obrigatórios. Deixe em branco para desvincular.</p><form data-form="owner-link" class="stack">${field('username', 'Identificador da minha conta', link.username)}<button class="button">Salvar vínculo</button></form></article>`,
    );
  }
  if (tab === 'community') mountCommunity(request, render);
  if (tab === 'instagram') void mountInstagramPhone(request);
  enhanceNavigation(main);
  document.querySelector('.admin-mobile-nav')?.remove();
  document.body.insertAdjacentHTML('beforeend', mobileAdminNav());
  refreshIcons();
  const entrance = animateContent(main);
  if (scrollTarget) {
    await entrance?.finished.catch(() => {});
    main.querySelector(scrollTarget)?.scrollIntoView({ block: 'start', behavior: 'instant' });
  }
}
document.addEventListener('click', async (e) => {
  const b = e.target.closest('[data-action]');
  if (!b) return;
  const action = b.dataset.action;
  try {
    if (action === 'close-dialog') {
      document.querySelector('#dialog').close();
      return;
    }
    if (action === 'admin-theme') {
      const value = applyTheme(resolvedTheme() === 'dark' ? 'light' : 'dark');
      b.innerHTML = icon(value === 'dark' ? 'sun' : 'moon');
      b.setAttribute('aria-label', value === 'dark' ? 'Ativar modo claro' : 'Ativar modo escuro');
      refreshIcons();
      return;
    }
    if (action === 'admin-more') {
      adminExpanded = !adminExpanded;
      document.querySelector('.admin-mobile-nav').outerHTML = mobileAdminNav();
      refreshIcons();
      return;
    }
    if (action === 'ig-page') instagramPage = Number(b.dataset.page);
    else if (action === 'ig-export' || action === 'ig-api') {
      if (
        !(await confirmAction(
          'Ativar somente novas publicações?',
          `<p>O acervo atual será marcado como histórico e nunca será preparado. ${action === 'ig-api' ? 'Novas publicações serão enviadas automaticamente à conta profissional @voz.professor.' : 'Novas publicações terão imagens e legendas preparadas para baixar; nenhum post será enviado ao Instagram.'}</p>`,
          'Ativar para publicações futuras',
        ))
      )
        return;
      await request('/instagram/activate', {
        confirmation: 'SOMENTE NOVAS PUBLICACOES',
        mode: action === 'ig-api' ? 'api' : 'export',
        intervalMinutes: 30,
      });
    } else if (action === 'ig-pause') await request('/instagram/pause', {});
    else if (action === 'ig-check') {
      await request('/instagram/check', {});
      toast('Verificação solicitada. Atualize o estado em alguns instantes.');
    } else if (action === 'ig-retry') {
      if (
        !(await confirmAction(
          'Reverificar publicação?',
          '<p>A referência original e o conteúdo precisam estar corretos. Operações sem confirmação não são reenviadas.</p>',
          'Reverificar',
        ))
      )
        return;
      await request('/instagram/' + b.dataset.id + '/retry', { confirmation: 'REVISADO' });
    }
    if (action === 'tab') {
      adminExpanded = false;
      document.querySelector('#dialog').close();
      tab = b.dataset.tab;
      window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
      editing = null;
    } else if (action === 'logout') {
      resetCommunity();
      await request('/auth/logout', {});
      clearSession();
    } else if (action === 'new') editing = '';
    else if (action === 'edit') editing = b.dataset.id;
    else if (action === 'cancel') editing = null;
    else if (action === 'disable-all' || action === 'enable-all') {
      const enable = action === 'enable-all';
      if (
        !(await confirmAction(
          enable ? 'Habilitar todas as ferramentas?' : 'Desabilitar todas as ferramentas?',
          `<p>${enable ? 'Todas as ferramentas voltarão a ficar disponíveis. Os limites financeiros da IA permanecem iguais.' : 'O site ficará sem conteúdo e ferramentas visíveis, mantendo o cabeçalho. Os registros continuam guardados para reativação.'}</p>`,
          enable ? 'Sim, habilitar todas' : 'Sim, desabilitar todas',
        ))
      )
        return;
      await request(
        '/settings',
        {
          features: Object.fromEntries(
            Object.keys(FEATURES).map((k) => [k, action === 'enable-all']),
          ),
        },
        'PUT',
      );
      toast('Ferramentas atualizadas.');
    } else if (action === 'ai-pause') {
      if (
        !(await confirmAction(
          'Confirmar controle da IA',
          `<p>${b.dataset.paused === 'true' ? 'Pausar as consultas com IA?' : 'Retomar as consultas com os limites de uso e orçamento atuais?'}</p>`,
        ))
      )
        return;
      await request('/automation/pause', { paused: b.dataset.paused === 'true' });
      toast('Controle de consultas atualizado.');
    } else if (action === 'sync') {
      await request('/automation/run', {});
      toast('Verificação solicitada. Atualize o estado em alguns instantes.');
    } else if (action === 'archive') {
      await request('/records/' + encodeURIComponent(b.dataset.id) + '/archive', {});
      toast('Publicação retirada do site.');
    } else if (action === 'delete-story') {
      const r = items.find((r) => r.id === b.dataset.id);
      dialog(
        'Excluir relato definitivamente',
        `<p>Excluir <strong>${h(r.title)}</strong> e seu histórico de revisões do banco ativo? Esta ação não pode ser desfeita no painel. Backups anteriores e e-mails recebidos não são apagados por este botão.</p><form data-form="delete-story" data-id="${h(r.id)}" class="stack">${field('confirmation', 'Digite EXCLUIR para confirmar', '', 'text', 'required autocomplete="off" pattern="EXCLUIR"')}<button class="button danger">Excluir definitivamente</button><button class="button" type="button" data-action="close-dialog">Cancelar</button></form>`,
      );
      return;
    } else if (action === 'publish') {
      const r = items.find((r) => r.id === b.dataset.id);
      dialog(
        'Revisar publicação',
        `<h3>${h(r.title)}</h3><p style="white-space:pre-wrap">${h(r.body)}</p><form data-form="publish" data-id="${h(r.id)}" class="stack">${check('attestation', 'Conferi o texto, a autorização e removi contatos/dados que não devem ser públicos.')}<button class="button primary">Publicar no site</button></form>`,
      );
      return;
    }
    await render({ scrollTarget: action === 'ig-page' ? '#instagram-queue-results' : null });
    if (action === 'tab') window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
  } catch (error) {
    toast(error.message);
  }
});
document.addEventListener('change', async (e) => {
  if (!e.target.dataset.feature) return;
  const input = e.target,
    key = input.dataset.feature,
    desired = input.checked;
  input.checked = !!config.features[key];
  input.disabled = true;
  try {
    if (
      !(await confirmAction(
        `${desired ? 'Habilitar' : 'Desabilitar'} ferramenta?`,
        `<h3>${h(FEATURES[key])}</h3><p>${h(FEATURE_HELP[key][1])}</p><p>A alteração será aplicada ao site somente após sua confirmação.</p>`,
        desired ? 'Sim, habilitar' : 'Sim, desabilitar',
      ))
    )
      return;
    const latest = await request('/settings');
    const features = { ...latest.features, [key]: desired };
    config = await request('/settings', { features }, 'PUT');
    input.checked = !!config.features[key];
    toast('Ferramenta atualizada.');
  } catch (error) {
    toast(error.message);
  } finally {
    input.disabled = false;
    input.focus();
  }
});
document.addEventListener('submit', async (e) => {
  const form = e.target.closest('form[data-form]');
  if (!form) return;
  e.preventDefault();
  const v = Object.fromEntries(new FormData(form));
  try {
    if (form.dataset.form === 'owner-link') {
      const username = form.elements.username.value.trim();
      if (
        !confirm(
          username
            ? 'Vincular a gestão à conta ' + username + '?'
            : 'Desvincular a gestão da sala?',
        )
      )
        return;
      await request('/classroom-link', { username }, 'PUT');
      toast('Vínculo atualizado. Reabra a sala.');
      return;
    }
    if (form.dataset.form === 'ig-settings') {
      await request(
        '/instagram/settings',
        Object.fromEntries(Object.entries(v).map(([k, n]) => [k, Number(n)])),
        'PUT',
      );
      toast('Horários atualizados.');
    } else if (form.dataset.form === 'login') {
      const data = await request('/auth/login', {
        password: v.password,
        ...(secondFactorRequired ? { code: v.code } : {}),
      });
      session = data.user;
      csrf = data.csrf;
      logoutMessage = '';
      idleGuard.start(data);
    } else if (form.dataset.form === 'owner-profile') {
      const photo = editedPhoto(form);
      owner = await request(
        '/profile',
        {
          name: v.name,
          avatar: v.removeAvatar ? '' : photo || owner.avatar || '',
          idleMinutes: Number(v.idleMinutes),
        },
        'PUT',
      );
      session.name = owner.name;
      idleGuard.configure(owner.idleMinutes);
      toast('Perfil salvo no servidor privado.');
    } else if (form.dataset.form === 'delete-story') {
      await request(
        '/stories/' + encodeURIComponent(form.dataset.id),
        { confirmation: v.confirmation },
        'DELETE',
      );
      editing = null;
      document.querySelector('#dialog').close();
      toast('Relato e revisões excluídos do banco ativo.');
    } else if (form.dataset.form === 'publish') {
      if (!v.attestation) throw new Error('Confirme a revisão antes de publicar.');
      await request('/records/' + encodeURIComponent(form.dataset.id) + '/publish', {
        attestation: true,
      });
      document.querySelector('#dialog').close();
    } else {
      const data =
        form.dataset.form === 'story'
          ? {
              title: v.title,
              categories: new FormData(form).getAll('categories'),
              body: v.body,
              author: v.anonymous ? '' : v.author,
              anonymous: !!v.anonymous,
              consent: !!v.consent,
              sourceName: 'Relato autorizado enviado por e-mail',
              sourceDate: new Date().toISOString().slice(0, 10),
            }
          : JSON.parse(v.json);
      await request(
        '/records/' + tab + (editing ? '/' + encodeURIComponent(editing) : ''),
        data,
        editing ? 'PUT' : 'POST',
      );
      editing = null;
      toast('Rascunho salvo. Revise para publicar.');
    }
    await render();
  } catch (error) {
    toast(error.message);
  }
});
installPhotoEditor();
installMotion();
request('/auth/session')
  .then((data) => {
    session = data.user;
    csrf = data.csrf;
    secondFactorRequired = data.secondFactorRequired;
    if (session) idleGuard.start(data);
    return render();
  })
  .catch((e) => {
    document.querySelector('#main').innerHTML = empty('Painel indisponível', e.message);
  });

document.addEventListener('click', async (e) => {
  const b = e.target.closest('[data-discussion]');
  if (!b) return;
  if (
    !confirm(b.dataset.discussion === 'approved' ? 'Publicar comentário?' : 'Remover comentário?')
  )
    return;
  try {
    await request('/discussion/' + b.dataset.id, { status: b.dataset.discussion }, 'PUT');
    await render();
  } catch (err) {
    toast(err.message);
  }
});
