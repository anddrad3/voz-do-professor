import { guidance } from '../../shared/agent-policy.js';
import './agent.css';
import { safeHistory } from './agent-intent.js';
import { mountReader, userExcerpt } from './document-reader.js';
import { state, enabled, locationFilters, savePrivate } from '../api.js';

import { h, field, select, heading, external, refreshIcons, toast } from '../ui.js';
import { formatAiText } from '../../shared/ai-text.js';
import { TERMS_VERSION } from '../../shared/terms.js';

import { attachSuggestions } from './assistant.js';

const areas = {
  news: 'Notícias de educação',
  law: 'Direitos e legislação',
  salary: 'Piso e carreira',
  jobs: 'Vagas privadas',
  contests: 'Concursos públicos',
  guide: 'Usar a plataforma',
};
const conversations = new Map();
let aborter;
const trialKey='voz-agent-trial-v1';
let consumed=false;
export function trialUsed(){
  try{return consumed||localStorage.getItem(trialKey)==='used'}catch{return consumed}
}
export function endTrial(form){
  consumed=true;
  try{localStorage.setItem(trialKey,'used')}catch{}
  const notice=form.querySelector('[data-trial]');
  if(notice){
    notice.innerHTML='<a class="button primary" href="#/perfil">Entrar para continuar a conversa</a>';
    form.querySelector('.dock-ok').hidden=true;
    form.elements.consent.required=false;
    form.querySelector('.place-question').hidden=true;
  }
}
const session = (area) => {
  if (!conversations.has(area)) conversations.set(area, []);
  return conversations.get(area);
};
function recordCard(r) {
  if (r.kind === 'opportunity' && r.type !== 'Seleção privada') {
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
  return `<article class="agent-record"><a href="#/detalhe/${encodeURIComponent(r.id)}">${h(r.title)}</a><small>${h([r.type, r.city, r.state].filter(Boolean).join(' · '))}</small>${r.salary != null ? `<p>Remuneração no catálogo: ${h(Number(r.salary).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }))}</p>` : ''}${r.closes ? `<p>Prazo registrado: ${h(r.closes)} · confirme situação na fonte</p>` : ''}<small>Atualizado em ${h(new Date(r.updatedAt).toLocaleDateString('pt-BR'))}</small>${r.sourceUrl ? external(r.sourceUrl, r.sourceName || 'Fonte original') : ''}</article>`;
}
function turnsMarkup(area) {
  return session(area)
    .map((turn, index) =>
      turn.role === 'user'
        ? `<article class="agent-turn user"><span class="sr-only">Sua pergunta</span><p>${h(turn.text)}</p></article>`
        : `<article class="agent-turn assistant" data-agent-answer="${index}"><div class="meta">Assistente IA · ${h(new Date(turn.generatedAt).toLocaleString('pt-BR'))}</div><div class="ai-text">${formatAiText(turn.text)}</div>${turn.records?.length ? `<h3>Referências do catálogo</h3><p class="muted small-text">Confira os dados diretamente nas fontes antes de usar a informação.</p><div class="agent-records">${turn.records.map(recordCard).join('')}</div>` : ''}${turn.sources.length ? '<h3>Fontes consultadas na web</h3>' : ''}<ul>${turn.sources.map((s) => `<li>${external(s.url, s.title)}</li>`).join('')}</ul><div class="ai-suggestions"></div><p class="muted small-text">${turn.local ? 'Orientação do portal' : 'Síntese por IA · confirme informações na fonte'} · ${h(turn.model)}</p>${enabled('alerts') ? `<button class="button small" data-agent-save="${index}" type="button">Salvar na Minha Sala de Aula</button>` : ''}</article>`,
    )
    .join('');
}
let focus = [];
export { turnsMarkup, areas };
export function portalReply(form, area, message, text) {
  const turns = session(area);
  turns.push(
    { role: 'user', text: message },
    {
      role: 'assistant',
      local: true,
      text,
      sources: [],
      model: 'Bigode',
      generatedAt: new Date().toISOString(),
    },
  );
  if (turns.length > 12) turns.splice(0, turns.length - 12);
  const list = form.querySelector('.agent-turns');
  list.innerHTML = turnsMarkup(area);
  for (const el of list.querySelectorAll('[data-agent-answer]'))
    attachSuggestions(el, turns[Number(el.dataset.agentAnswer)].searchSuggestions);
  form.elements.message.value = '';
  form.querySelector('.agent-status').textContent = '';
  form.querySelector('.dock-body').scrollTop =
    list.lastElementChild.offsetTop - list.firstElementChild.offsetTop;
}
export function portalGuide(q) {
  return guidance({ ...q, history: session(q.area) });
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
  shell.querySelector('[data-agent-clear]').addEventListener('click', () => {
    aborter?.abort();
    conversations.delete(area);
    shell.querySelector('.agent-turns').replaceChildren();
    shell.querySelector('[name=message]').value = '';
    shell.querySelector('.agent-status').textContent = 'Conversa apagada desta aba.';
  });
  shell.addEventListener('click', (e) => {
    const b = e.target.closest('[data-agent-save]');
    if (!b || !enabled('alerts')) return;
    const t = session(area)[Number(b.dataset.agentSave)];
    if (!t) return;
    if (!state.vaultReady) {
      toast('Entre na Minha Sala de Aula antes de salvar.');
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
export async function submitAgent(form, article = '') {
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
    .map((t) => ({ role: t.role, text: safeHistory(t.text) }))
    .filter((t) => t.text.length >= 2);
  const list = shell.querySelector('.agent-turns'),
    status = form.querySelector('.agent-status'),
    mascot = shell.querySelector('.agent-mascot');
  const buttons = [
    ...form.querySelectorAll('button:not([data-hide]):not([data-sections]):not([data-agent-clear]),select'),
  ].filter((el) => !el.disabled);
  const controller = new AbortController();
  aborter?.abort();
  aborter = controller;
  form.dataset.busy = 'true';
  buttons.forEach((b) => (b.disabled = true));
  mascot.dataset.state = 'searching';
  status.textContent = 'Consultando catálogo e fontes. Você pode continuar navegando.';
  try {
    const trial=!state.memberUser;
    const response = await fetch(`${import.meta.env.BASE_URL}api/agent/${trial?'trial':'conversation'}`, {
      method: 'POST',
      credentials: 'same-origin',
      referrerPolicy: 'no-referrer',
      signal: controller.signal,
      headers: trial?{'Content-Type':'application/json'}:await (await import('./member-client.js')).memberHeaders(),
      body: JSON.stringify({
        area,
        message: article
          ? (message + ' — Publicação em leitura: ' + article).slice(0, 1000)
          : message,
        ...(trial?{}:userExcerpt(form)),
        history:trial?[]:history,
        focus: area === 'research' ? focus : [],
        state: area === 'research' ? '' : region.state || '',
        city: area === 'research' ? '' : region.city || '',
        consent: true,
        eligible: true,
        statisticsConsent: true,
        termsVersion: TERMS_VERSION,
      }),
    });
    const answer = await response.json().catch(() => {
      throw Error('A IA não respondeu. Tente novamente em instantes.');
    });
    if(trial && (response.ok||response.status===401))endTrial(form);
    if (!response.ok) throw Error(answer.error || 'Não foi possível concluir a consulta.');
    if (controller.signal.aborted) return;
    const use = form.querySelector('[data-use]');
    if (use) use.checked = false;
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
    if (form.elements.message.value.trim() === message) form.elements.message.value = '';
    mascot.dataset.state = 'found';
    status.textContent = answer.local
      ? ''
      : answer.cached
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
  ['voz-local-cleared', 'voz-session-ended'].forEach((event) =>
    window.addEventListener(event, () => {
      aborter?.abort();
      conversations.clear();
    }),
  );
