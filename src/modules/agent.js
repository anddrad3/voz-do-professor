import './agent.css';
import {reader,mountReader,userExcerpt} from './document-reader.js';
import { state, enabled, locationFilters, savePrivate } from '../api.js';
import { BRAZIL_STATES } from '../../shared/assistant.js';
import { h, field, select, heading, external, refreshIcons, toast } from '../ui.js';
import { formatAiText } from '../../shared/ai-text.js';
import { TERMS_VERSION } from '../../shared/terms.js';
import { agentMascot } from './agent-mascot.js';
import { attachSuggestions } from './assistant.js';

const areas = {
  news: 'Notícias de educação',
  law: 'Direitos e legislação',
  salary: 'Piso e carreira',
  jobs: 'Vagas privadas',
  contests: 'Concursos públicos',
  guide: 'Usar a plataforma',
  research: 'Pesquisa acadêmica',
};
const examples = {
  research: [
    'Como essas pesquisas se conectam? Diferencie citações de relações temáticas.',
    'Encontre fontes históricas para aprofundar essa pesquisa.',
  ],
  contests: [
    'Procure concursos para professores de Filosofia.',
    'Quais inscrições encerram nesta semana?',
  ],
  jobs: ['Procure vagas privadas para professores na minha região.'],
  law: ['Onde encontro a legislação educacional vigente?'],
  news: ['Quais são as notícias de educação mais recentes?'],
  salary: ['Qual é o piso nacional do magistério e a jornada de referência?'],
  guide: ['Como salvo uma notícia na Minha Sala de Aula?'],
};
const conversations = new Map();
let aborter;
const session = (area) => {
  if (!conversations.has(area)) conversations.set(area, []);
  return conversations.get(area);
};
export function agentLink(area = 'guide') {
  return enabled('agent') && enabled('ai')
    ? `<a class="button agent-shortcut" href="#/assistente/${h(area)}">${agentMascot()}Conversar com o assistente</a>`
    : '';
}
function recordCard(r) {
  if (r.kind === 'opportunity') {
    const lines = [
      ['Instituição', r.organization],
      ['Área', r.discipline],
      ['Local', [r.city, r.state].filter(Boolean).join(' · ')],
      [
        'Distância aproximada',
        r.distanceKm != null
          ? r.distanceKm.toLocaleString('pt-BR') + ' km em linha reta entre sedes municipais'
          : '',
      ],
      [
        'Remuneração',
        r.salary != null
          ? r.salary.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
          : '',
      ],
      ['Jornada', r.hours ? r.hours + ' h' : ''],
      ['Formação', r.education],
      ['Requisitos', r.requirements],
      [
        'Inscrições',
        r.opens && r.closes ? r.opens + ' a ' + r.closes : r.closes ? 'Até ' + r.closes : '',
      ],
      ['Prova', r.examDate],
      ['Vagas e taxa', 'Consulte o edital. Esses campos não estão estruturados no catálogo.'],
    ];
    return `<article class="agent-record"><p class="meta">${h(r.status)}</p><h3><a href="#/detalhe/${encodeURIComponent(r.id)}">${h(r.title)}</a></h3><dl>${lines.map(([label, value]) => `<dt>${label}</dt><dd>${h(value || 'Não informado')}</dd>`).join('')}</dl><small>Atualizado em ${h(new Date(r.updatedAt).toLocaleDateString('pt-BR'))}</small>${external(r.sourceUrl, r.sourceName || 'Consultar fonte')}${external(r.registrationUrl, 'Inscrição')}</article>`;
  }
  return `<article class="agent-record"><a href="#/${r.kind === 'academic' ? 'academia' : 'detalhe'}/${encodeURIComponent(r.id)}">${h(r.title)}</a><small>${h([r.type, r.city, r.state].filter(Boolean).join(' · '))}</small>${r.salary != null ? `<p>Remuneração no catálogo: ${h(Number(r.salary).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }))}</p>` : ''}${r.closes ? `<p>Prazo registrado: ${h(r.closes)} · confirme situação na fonte</p>` : ''}<small>Atualizado em ${h(new Date(r.updatedAt).toLocaleDateString('pt-BR'))}</small>${r.sourceUrl ? external(r.sourceUrl, r.sourceName || 'Fonte original') : ''}</article>`;
}
function turnsMarkup(area) {
  return session(area)
    .map((turn, index) =>
      turn.role === 'user'
        ? `<article class="agent-turn user"><span class="sr-only">Sua pergunta</span><p>${h(turn.text)}</p></article>`
        : `<article class="agent-turn assistant" data-agent-answer="${index}"><div class="meta">Assistente IA · ${h(new Date(turn.generatedAt).toLocaleString('pt-BR'))}</div><div class="ai-text">${formatAiText(turn.text)}</div>${turn.records?.length ? `<h3>Referências do catálogo</h3><p class="muted small-text">Confira os dados diretamente nas fontes antes de usar a informação.</p><div class="agent-records">${turn.records.map(recordCard).join('')}</div>` : ''}<h3>Fontes consultadas na web</h3><ul>${turn.sources.map((s) => `<li>${external(s.url, s.title)}</li>`).join('')}</ul><div class="ai-suggestions"></div><p class="muted small-text">Síntese por IA; confirme informações na fonte. ${h(turn.model)}</p>${enabled('alerts') ? `<button class="button small" data-agent-save="${index}" type="button">Salvar na Minha Sala de Aula</button>` : ''}</article>`,
    )
    .join('');
}
let focus = [];
export function agentPage(area = 'guide') {
  const selected = /^research-([a-f0-9-]{36}(?:_[a-f0-9-]{36})?)$/.exec(area);
  const keys = selected ? selected[1].split('_') : [];
  if (selected) area = 'research';
  if (keys.join() !== focus.join()) {
    aborter?.abort();
    conversations.delete('research');
    focus = keys;
  }
  if (area === 'research' && !enabled('academic')) area = 'guide';
  if (!enabled('agent') || !enabled('ai'))
    return heading(
      'Atualização Japonesa',
      'Assistente indisponível',
      'Esta ferramenta ainda não está habilitada.',
    );
  if (!Object.hasOwn(areas, area)) area = 'guide';
  const region = locationFilters(
    { news: 'content', law: 'content', salary: 'content', jobs: 'jobs', contests: 'contests' }[
      area
    ] || 'content',
  );
  return (
    heading(
      'Inteligência a serviço de quem ensina',
      'Vamos pesquisar juntos',
      'Uma conversa sobre educação, com contexto e fontes verificáveis.',
    ) +
    (focus.length
      ? `<p class="agent-shortcut">Fichas em contexto · ${focus.map((id, i) => `<a href="#/academia/${id}">Documento ${i + 1}</a>`).join(' · ')}. Somente metadados públicos e relações são enviados ao consultar.</p>`
      : '') +
    `<section class="agent-shell" data-agent-area="${area}" data-cs="skip"><header class="agent-intro">${agentMascot()}<div><h2>Assistente Voz do Professor</h2><p>Sou uma IA inspirada na identidade do projeto.</p></div></header><div class="agent-turns">${turnsMarkup(area)}</div><form data-form="agent" class="agent-form"><div class="agent-context"><label>Área<select name="area">${Object.entries(
      areas,
    )
      .map(
        ([key, value]) =>
          `<option value="${key}" ${key === area ? 'selected' : ''}>${value}</option>`,
      )
      .join(
        '',
      )}</select></label>${area === 'research' ? '' : `<details class="agent-location"><summary>Região · ${h([region.city, region.state].filter(Boolean).join(' / ') || 'Brasil')}</summary><div class="form-grid">${select('state', 'UF', BRAZIL_STATES, region.state)}${field('city', 'Cidade', region.city || '', 'text', 'maxlength="80"')}<button class="button small" type="button" data-action="geolocate">Usar minha localização</button></div><small>Apenas a cidade e o estado informados acompanham a pergunta. A distância é aproximada entre sedes municipais.</small></details>`}</div><div class="agent-prompts">${examples[area].map((t) => `<button type="button" class="button small" data-agent-prompt="${h(t)}">${h(t)}</button>`).join('')}</div><label>Sua pergunta<textarea name="message" required maxlength="1000" placeholder="Conte o que você procura na educação…"></textarea></label>${reader(area)}<label class="agent-consent"><input type="checkbox" name="consent" required>Tenho 18 anos ou mais, sou profissional da educação no Brasil e autorizo enviar pergunta, últimos turnos e região ao Google. Não informarei dados pessoais. Concordo com estatísticas agregadas por tema e estado, sem guardar meu texto.</label><p class="muted small-text">A conversa fica na memória desta aba. Entre pela <a href="#/perfil">Minha Sala de Aula</a> para consultar. Só é guardada no cofre se você escolher Salvar. Consultas compartilham os limites e o orçamento do portal.</p><div class="form-actions"><button class="button primary" ${state.config.ai?.interactive === true ? '' : 'disabled'}>Enviar pergunta</button><button type="button" class="button" data-agent-clear>Nova conversa</button></div><div class="agent-status" role="status"></div></form></section>`
  );
}
export function hydrateAgent(root) {
  const shell = root.querySelector('[data-agent-area]');
  if (!shell) return;
  mountReader(shell);
  const area = shell.dataset.agentArea;
  shell
    .querySelectorAll('[data-agent-answer]')
    .forEach((el) =>
      attachSuggestions(el, session(area)[Number(el.dataset.agentAnswer)]?.searchSuggestions),
    );
  shell.querySelectorAll('[data-agent-prompt]').forEach((b) =>
    b.addEventListener('click', () => {
      const input = shell.querySelector('[name=message]');
      input.value = b.dataset.agentPrompt;
      input.focus();
    }),
  );
  shell.querySelector('[name="area"]').addEventListener('change', (e) => {
    location.hash = '#/assistente/' + e.target.value;
  });
  shell.querySelector('[data-agent-clear]').addEventListener('click', () => {
    aborter?.abort();
    conversations.delete(area);
    shell.querySelector('.agent-turns').replaceChildren();
    shell.querySelector('textarea').value = '';
    shell.querySelector('.agent-status').textContent = 'Conversa apagada desta aba.';
  });
  shell.addEventListener('click', (e) => {
    const b = e.target.closest('[data-agent-save]');
    if (!b || !enabled('alerts')) return;
    const t = session(area)[Number(b.dataset.agentSave)];
    if (!t) return;
    if (!state.vaultReady) {
      toast('Abra o cofre na Minha Sala de Aula antes de salvar.');
      return;
    }
    state.chats = [
      ...(state.chats || []),
      {
        id: crypto.randomUUID(),
        title: 'Conversa · ' + areas[area],
        text: t.text,
        sources: t.sources,
        generatedAt: t.generatedAt,
        model: t.model,
        searchSuggestions: t.searchSuggestions,
      },
    ].slice(-20);
    void savePrivate().catch(() => {});
  });
}
export async function submitAgent(form) {
  if (form.dataset.busy) return;
  const shell = form.closest('[data-agent-area]'),
    area = shell.dataset.agentArea,
    region = locationFilters(
      { news: 'content', law: 'content', salary: 'content', jobs: 'jobs', contests: 'contests' }[
        area
      ] || 'content',
    );
  const message = form.elements.message.value.trim();
  if (!message || !form.reportValidity()) return;
  if (area !== 'research') {
    region.city = form.elements.city.value.trim();
    region.state = form.elements.state.value;
    if (region.city && !region.state) throw Error('Selecione a UF da cidade.');
    if (/\d+\s*(km|quilômetros)/i.test(message) && !region.city)
      throw Error('Informe sua cidade em Região para buscar por distância.');
  }
  const history = session(area)
    .slice(-6)
    .map((t) => ({ role: t.role, text: t.text.slice(0, 1000) }));
  const list = shell.querySelector('.agent-turns'),
    status = form.querySelector('.agent-status'),
    mascot = shell.querySelector('.agent-mascot');
  const buttons = [...form.querySelectorAll('button,select')];
  const controller = new AbortController();
  aborter?.abort();
  aborter = controller;
  form.dataset.busy = 'true';
  buttons.forEach((b) => (b.disabled = true));
  mascot.dataset.state = 'searching';
  status.textContent = 'Consultando catálogo e fontes. Você pode continuar navegando.';
  try {
    const response = await fetch(`${import.meta.env.BASE_URL}api/agent/conversation`, {
      method: 'POST',
      credentials: 'same-origin',
      referrerPolicy: 'no-referrer',
      signal: controller.signal,
      headers: await (await import('./member-client.js')).memberHeaders(),
      body: JSON.stringify({
        area,
        message,
        ...userExcerpt(form),
        history,
        focus: area === 'research' ? focus : [],
        state: area === 'research' ? '' : region.state || '',
        city: area === 'research' ? '' : region.city || '',
        consent: true,
        eligible: true,
        statisticsConsent: true,
        termsVersion: TERMS_VERSION,
      }),
    });
    const answer = await response.json();
    if (!response.ok) throw Error(answer.error || 'Não foi possível concluir a consulta.');
    if (controller.signal.aborted) return;
    const use=form.querySelector('[data-use]');if(use)use.checked=false;
    const turns = session(area);
    turns.push({ role: 'user', text: message }, { role: 'assistant', ...answer });
    if (turns.length > 12) turns.splice(0, turns.length - 12);
    if (!shell.isConnected) return;
    list.innerHTML = turnsMarkup(area);
    list
      .querySelectorAll('[data-agent-answer]')
      .forEach((el) =>
        attachSuggestions(el, turns[Number(el.dataset.agentAnswer)].searchSuggestions),
      );
    form.elements.message.value = '';
    mascot.dataset.state = 'found';
    status.textContent = answer.cached
      ? 'Resposta recente recuperada, sem nova chamada à IA.'
      : 'Resposta concluída. Confira as fontes antes de decidir.';
    refreshIcons();
  } catch (error) {
    if (error.name !== 'AbortError') {
      status.textContent = error.message;
      mascot.dataset.state = 'difficulty';
    }
  } finally {
    delete form.dataset.busy;
    buttons.forEach((b) => (b.disabled = false));
    if (aborter === controller) aborter = null;
  }
}
if (typeof window !== 'undefined')
  window.addEventListener('voz-local-cleared', () => {
    aborter?.abort();
    conversations.clear();
  });
