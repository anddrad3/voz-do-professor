import { h, icon, toast, refreshIcons } from '../ui.js';
import { state, enabled, locationFilters } from '../api.js';
import { reader } from './document-reader.js';
import { submitAgent, hydrateAgent, turnsMarkup, areas } from './agent.js';
import { normalize } from '../../shared/filter.js';
import { TYPES } from './catalog.js';
import { stage, react } from './stage.js';

const prompts = {
  direitos: ['Recentes', ...TYPES],
  trabalhos: ['Escolas em Franca SP', 'Vagas privadas', 'Concursos abertos', 'Ler edital'],
  voz: ['Como enviar um relato?', 'Como manter o anonimato?', 'Como retirar meu relato?'],
  perfil: ['Como salvar uma notícia?', 'Como recuperar o acesso?', 'Como enviar um relato?'],
  estatisticas: [
    'Relatos em SP',
    'Todos os dados',
    'O que significa alcance?',
    'Como interpretar as visualizações?',
  ],
  transparencia: ['Quais são as fontes?', 'Como meus dados são tratados?'],
  detalhe: ['Resuma a publicação', 'Qual a fonte original?', 'Explique o contexto'],
  busca: ['Encontrar notícias', 'Pesquisar legislação', 'Procurar vagas privadas'],
  default: ['Como usar o portal?', 'Encontrar notícias', 'Consultar o piso salarial'],
};
let regionData, recognizer;
async function region(text) {
  const term = normalize(text)
    .replace(/[^\p{L}0-9]+/gu, ' ')
    .trim();
  const uf = text.match(/\b([A-Z]{2})\b(?!.*\b[A-Z]{2}\b)/)?.[1];
  regionData ??= fetch(import.meta.env.BASE_URL + 'data/municipios.json')
    .then((r) => r.json())
    .then((rows) =>
      rows
        .map(([c, s]) => [c, s, normalize(c).replace(/[^a-z0-9]+/g, ' ')])
        .sort((a, b) => b[2].length - a[2].length),
    );
  const rows = await regionData;
  const state = rows.some((r) => r[1] === uf) ? uf : '';
  const hits = rows.filter(
    ([, s, n]) => (!state || s === state) && (' ' + term + ' ').includes(' ' + n + ' '),
  );
  if (hits.length && hits[0][2] === hits[1]?.[2])
    throw Error('Acrescente a sigla do estado após a cidade, como Franca SP.');
  return hits.length ? { city: hits[0][0], state: hits[0][1] } : state ? { state, city: '' } : {};
}
function intent(text, fallback) {
  const q = normalize(text);
  return /concurso|edital|selecao publica/.test(q)
    ? 'contests'
    : /vaga|emprego|privad|particular/.test(q)
      ? 'jobs'
      : /piso|salario|carreira/.test(q)
        ? 'salary'
        : /legisla|direito|\blei\b/.test(q)
          ? 'law'
          : /noticia|recente/.test(q)
            ? 'news'
            : fallback;
}
function dictate(input, btn) {
  const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!Recognition)
    return toast('Ditado indisponível neste navegador. Use o microfone do teclado.');
  if (recognizer) {
    recognizer.stop();
    return;
  }
  const speech = new Recognition();
  recognizer = speech;
  speech.lang = 'pt-BR';
  speech.interimResults = false;
  speech.onresult = (e) => {
    input.value = e.results[0][0].transcript.slice(0, 1000);
    input.focus();
  };
  speech.onend = () => {
    if (recognizer === speech) recognizer = null;
    btn.classList.remove('listening');
    btn.setAttribute('aria-pressed', 'false');
  };
  speech.onerror = () => toast('Não consegui ouvir. Confira a permissão do microfone.');
  try {
    speech.start();
    btn.classList.add('listening');
    btn.setAttribute('aria-pressed', 'true');
  } catch {
    speech.onend();
  }
}
export function dock(main, page, id, render) {
  recognizer?.abort();
  const old = document.querySelector('#companion');
  if (!enabled('agent') || !enabled('ai')) {
    old?.remove();
    return;
  }
  const root = old || document.createElement('aside');
  root.id = 'companion';
  root.dataset.cs = 'skip';
  root.setAttribute('aria-label', 'Voz do Professor · IA');
  if (!old) document.body.append(root);
  const fallback =
    page === 'trabalhos'
      ? id === 'concursos'
        ? 'contests'
        : 'jobs'
      : ['detalhe', 'direitos', 'busca'].includes(page)
        ? 'news'
        : 'guide';
  const article = page === 'detalhe' ? main.querySelector('h1,h2')?.textContent : '';
  const promptList = prompts[page] || prompts.default;
  const logged = !!state.memberUser;
  function draw(area, open = false, value = '') {
    root.classList.toggle('open', open);
    root.innerHTML = `<div id="runway"></div><div class="dock-shell" data-agent-area="${area}"><div class="dock-hints">${promptList.map((t) => `<button type="button">${h(t)}</button>`).join('')}</div>
 <form class="dock-form"><div class="dock-body"><div class="dock-title"><strong>${areas[area]} · IA</strong><button type="button" data-agent-clear>Limpar</button><button type="button" data-hide aria-label="Recolher conversa">${icon('chevron-down')}</button></div>
 <div class="agent-turns" aria-live="polite">${turnsMarkup(area)}</div>
 ${logged ? `${reader(area)}<label class="dock-ok"><input type="checkbox" required name="consent"> Tenho 18 anos ou mais, sou profissional da educação no Brasil e autorizo enviar pergunta, últimos turnos e região ao Google, com estatísticas agregadas. Não incluirei dados pessoais.</label>` : '<a class="button primary" href="#/perfil">Entre na Minha Sala de Aula para usar a IA</a>'}
 </div><input type="hidden" name="city"><input type="hidden" name="state"><span hidden class="agent-mascot"></span>
 <div class="ask-line"><textarea rows="1" maxlength="1000" aria-label="Pergunta para a IA" name="message" placeholder="${page === 'trabalhos' ? 'Disciplina, cidade, escola ou concurso…' : 'Pergunte à IA do Voz do Professor…'}" required>${h(value)}</textarea>
 <button type="button" data-talk aria-pressed="false" aria-label="Ditar pergunta" title="Ditado pelo navegador. Revise antes de enviar.">${icon('mic')}</button>
 <button class="send-ai" aria-label="Enviar pergunta">${icon('arrow-up')}</button></div>
 <div class="agent-status" role="status"></div></form></div>`;
    stage(root, main, page);
    hydrateAgent(root);
    const form = root.querySelector('form'),
      input = form.elements.message;
    const status = form.querySelector('.agent-status');
    const expand = () => {
      root.classList.add('open');
      if (!logged) react('think');
    };
    input.onfocus = expand;
    form.addEventListener('invalid', expand, true);
    root.querySelector('[data-hide]').onclick = () => {
      root.classList.remove('open');
      recognizer?.abort();
      status.textContent = '';
    };
    root.onkeydown = (e) => {
      if (e.key === 'Escape') root.querySelector('[data-hide]').click();
    };
    input.onkeydown = (e) => {
      if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
        e.preventDefault();
        form.requestSubmit();
      }
    };
    root.querySelector('[data-talk]').onclick = (e) => {
      expand();
      if (logged) dictate(input, e.currentTarget);
    };
    const suggest = async (t) => {
      if (page === 'direitos' && (t === 'Recentes' || TYPES.includes(t))) {
        state.filters.content =
          t === 'Recentes' ? { city: '', state: '', country: '' } : { type: t };
        state.catalogPage = 1;
        await render({ resetScroll: true });
        if (t === 'Recentes' || t === 'Notícia') return;
      }
      const value = t === 'Ler edital' ? 'Explique os requisitos deste edital.' : t;
      draw(intent(t, fallback), true, value);
      root.querySelector('textarea[name=message]').focus();
      if (t === 'Ler edital') root.querySelector('[data-reader]')?.setAttribute('open', '');
    };
    for (const b of root.querySelectorAll('.dock-hints button'))
      b.onclick = () => suggest(b.textContent);
    const job = main.querySelector('[data-job-prompt]');
    if (job) job.onclick = () => suggest('Vagas privadas para professores em ');
    form.onsubmit = async (e) => {
      e.preventDefault();
      e.stopPropagation();
      expand();
      if (!logged || !state.memberUser || form.dataset.busy) return;
      const text = input.value.trim();
      if (!text) return;
      const target = intent(text, area);
      if (target !== area) {
        const checked = form.elements.consent.checked;
        draw(target, true, text);
        const next = root.querySelector('form');
        next.elements.consent.checked = checked;
        next.requestSubmit();
        return;
      }
      try {
        if (page === 'estatisticas' && (await import('./statistics.js')).spokenPeriod(text)) {
          await render({ resetScroll: true });
          react('thumbs');
          return;
        }
        const filters = locationFilters(
          area === 'contests' ? 'contests' : area === 'jobs' ? 'jobs' : 'content',
        );
        const query = normalize(text),
          place = /\b(em|de|regiao|cidade|perto|escolas|noticias|vagas|concursos)\b/.test(query)
            ? await region(text)
            : {};
        if (!form.isConnected) return;
        const loc = { ...filters, ...place };
        form.elements.city.value = loc.state ? loc.city || '' : '';
        form.elements.state.value = loc.state || '';
        if (
          page === 'trabalhos' &&
          /escolas?|radar/.test(query) &&
          !/(vagas?|concursos?|emprego)/.test(query) &&
          loc.state
        ) {
          state.filters.school = {
            scope: loc.city ? 'city' : 'state',
            city: loc.city || '',
            state: loc.state,
            submitted: true,
            page: 1,
          };
          if (id && id !== 'radar') location.hash = '#/trabalhos';
          else render({ resetScroll: true });
          return;
        }
        if (page === 'direitos') {
          const type = TYPES.find((t) => query.includes(normalize(t)));
          const match = query.match(/(?:sobre|assunto|tema)\s+(.+?)(?:\s+em\s+|$)/);
          if (
            type ||
            place.state ||
            match ||
            /recentes|nacional|estadual|municipal|ensino |educacao infantil/.test(query)
          ) {
            const level = [
              'Educação Infantil',
              'Ensino Fundamental',
              'Ensino Médio',
              'Ensino Superior',
            ].find((t) => query.includes(normalize(t)));
            const scope = ['Nacional', 'Estadual', 'Municipal', 'Internacional'].find((t) =>
              new RegExp('\\\\b' + normalize(t) + '\\\\b').test(query),
            );
            state.filters.content = {
              ...place,
              ...(level ? { level } : {}),
              ...(scope ? { scope } : {}),
              ...(type ? { type } : {}),
              ...(match ? { q: match[1] } : {}),
            };
            state.catalogPage = 1;
            const markup = await catalog('content');
            if (!form.isConnected) return;
            main.innerHTML = markup;
            refreshIcons();
            const { arrangeCards } = await import('../ui.js');
            arrangeCards();
            (await import('./portal.js')).refreshDiscussion(main);
            window.scrollTo(0, 0);
          }
        }
        if (!state.config.ai?.interactive) throw Error('Consultas de IA indisponíveis no momento.');
        if (article) input.value = (text + ' — Publicação em leitura: ' + article).slice(0, 1000);
        react('think');
        await submitAgent(form);
        const feedback = form.querySelector('.agent-mascot').dataset.state;
        react(
          feedback === 'found'
            ? area === 'jobs' || area === 'contests'
              ? 'five'
              : 'thumbs'
            : 'sad',
        );
        const list = form.querySelector('.agent-turns');
        list.scrollTop = list.scrollHeight;
      } catch (err) {
        status.textContent = err.message;
        react('sad');
      }
    };
    refreshIcons();
  }
  draw(fallback);
}
