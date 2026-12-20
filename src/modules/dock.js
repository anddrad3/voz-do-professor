import './dock.css';
import { h, icon, toast, refreshIcons } from '../ui.js';
import { state, enabled, locationFilters } from '../api.js';
import { reader } from './document-reader.js';
import { askPlace } from './agent-place.js';

import {
  portalReply,
  portalGuide,
  submitAgent,
  hydrateAgent,
  turnsMarkup,
  areas,
} from './agent.js';
import { normalize } from '../../shared/filter.js';
import { intent, safeHistory } from './agent-intent.js';
import { BRAZIL_STATES } from '../../shared/assistant.js';
import { TYPES, catalog } from './catalog.js';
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
let regionData, recognizer, previous;
function measureDock(root) {
  const viewport = window.visualViewport;
  const update = () => {
    if (!root.isConnected) return;
    const h = viewport?.height || innerHeight;
    root.style.setProperty('--available', h + 'px');
    root.style.setProperty(
      '--keyboard',
      Math.max(0, innerHeight - h - (viewport?.offsetTop || 0)) + 'px',
    );
    document.documentElement.style.setProperty(
      '--reserve',
      Math.ceil(root.offsetHeight + 112) + 'px',
    );
  };
  const observer = new ResizeObserver(update);
  observer.observe(root);
  const minimize = (e) => {
    if (!root.contains(e.target) && matchMedia('(max-width:740px)').matches) {
      root.classList.remove('open');
      if (e.type === 'focusin' && e.target.matches('input,textarea,select'))
        root.classList.add('mini');
    }
  };
  for (const ev of ['focusin', 'pointerdown']) document.addEventListener(ev, minimize);
  for (const ev of ['resize', 'scroll']) viewport?.addEventListener(ev, update);
  return () => {
    observer.disconnect();
    for (const ev of ['focusin', 'pointerdown']) document.removeEventListener(ev, minimize);
    for (const ev of ['resize', 'scroll']) viewport?.removeEventListener(ev, update);
  };
}
async function cities() {
  regionData ??= fetch(import.meta.env.BASE_URL + 'data/municipios.json')
    .then((r) => r.json())
    .then((rows) =>
      rows
        .map(([c, s]) => [c, s, normalize(c).replace(/[^a-z0-9]+/g, ' ')])
        .sort((a, b) => b[2].length - a[2].length),
    );
  return regionData.catch(() => {
    regionData = null;
    return [];
  });
}
async function region(text) {
  const term = normalize(text)
    .replace(/[^\p{L}0-9]+/gu, ' ')
    .trim();
  const uf = text
    .match(/\b[A-Za-z]{2}\b/g)
    ?.reverse()
    .find(
      (w) =>
        BRAZIL_STATES.includes(w.toUpperCase()) &&
        (w === w.toUpperCase() || !/^(se|do|no|es|to|em|me|go|as|na|da|ao)$/i.test(w)),
    )
    ?.toUpperCase();
  const rows = await cities();
  const state = rows.some((r) => r[1] === uf) ? uf : '';
  const hits = rows.filter(
    ([, s, n]) =>
      (!state || s === state) &&
      (![
        'luz',
        'registro',
        'saude',
        'central',
        'planalto',
        'campo',
        'progresso',
        'bonito',
        'vitoria',
        'paulista',
        'alegria',
        'historia',
        'educacao',
        'vaga',
        'escola',
        'cidade',
        'modelo',
        'abre',
        'flores',
        'alto',
        'uniao',
      ].includes(n) ||
        state ||
        term.includes('em ' + n)) &&
      (' ' + term + ' ').includes(' ' + n + ' '),
  );
  if (hits.length && hits[0][2] === hits[1]?.[2])
    throw Error('Acrescente a sigla do estado após a cidade, como Franca SP.');
  return hits.length ? { city: hits[0][0], state: hits[0][1] } : state ? { state, city: '' } : {};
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
  previous?.();
  recognizer?.abort();
  const old = document.querySelector('#companion');
  if (!enabled('agent') || !enabled('ai')) {
    old?.remove();
    return;
  }
  const root = old || document.createElement('aside');
  root.id = 'companion';
  root.classList.remove('mini');
  root.dataset.cs = 'skip';
  root.setAttribute('aria-label', 'Voz do Professor · IA');
  if (!old) document.body.append(root);
  previous = measureDock(root);
  const fallback =
    page === 'trabalhos'
      ? id === 'concursos'
        ? 'contests'
        : 'jobs'
      : ['detalhe', 'direitos', 'busca'].includes(page)
        ? 'news'
        : 'guide';
  const record = state.records.get(id);
  const article =
    page === 'detalhe'
      ? safeHistory(
          [
            record?.title || main.querySelector('h1,h2')?.textContent,
            record?.sourceName,
            record?.summary || record?.body,
          ]
            .filter(Boolean)
            .join(' · '),
        ).slice(0, 580)
      : '';
  const promptList = prompts[page] || prompts.default;
  const logged = !!state.memberUser;
  function draw(area, open = false, value = '') {
    root.classList.toggle('open', open);
    root.innerHTML = `<button type="button" data-restore aria-label="Mostrar barra de IA">IA</button><div id="runway"></div><div class="dock-shell" data-agent-area="${area}"><button type="button" data-mini aria-label="Minimizar barra de IA">${icon('chevron-down')}</button><div class="dock-hints">${promptList.map((t) => `<button type="button">${h(t)}</button>`).join('')}</div>
 <form class="dock-form" novalidate><div class="dock-body"><div class="dock-title"><strong>${areas[area]} · IA</strong><button type="button" data-agent-clear>Limpar</button><button type="button" data-hide aria-label="Recolher conversa">${icon('chevron-down')}</button></div>
 <div class="agent-turns" aria-live="polite">${turnsMarkup(area)}</div>
 ${logged ? `${reader(area)}<div class="place-question" hidden></div><label class="dock-ok"><input type="checkbox" required name="consent"> Tenho 18 anos ou mais, sou profissional da educação no Brasil e autorizo enviar pergunta, últimos turnos e região ao Google, com estatísticas agregadas. Não incluirei dados pessoais.</label>` : '<a class="button primary" href="#/perfil">Entre na Minha Sala de Aula para usar a IA</a>'}
 </div><input type="hidden" name="city"><input type="hidden" name="state"><span hidden class="agent-mascot"></span>
 <div class="ask-line"><textarea rows="1" maxlength="1000" aria-label="Pergunta para a IA" name="message" placeholder="${page === 'trabalhos' ? 'Disciplina, cidade, escola ou concurso…' : 'Pergunte à IA do Voz do Professor…'}" required>${h(value)}</textarea>
 <button type="button" data-talk aria-pressed="false" aria-label="Ditar pergunta" title="Ditado pelo navegador. Revise antes de enviar.">${icon('mic')}</button>
 <button class="send-ai" aria-label="Enviar pergunta">${icon('arrow-up')}</button></div>
 <div class="agent-status" role="status"></div></form></div>`;
    root.querySelector('[data-mini]').onclick = () => {
      root.classList.remove('open');
      root.classList.add('mini');
      recognizer?.abort();
    };
    root.querySelector('[data-restore]').onclick = () => root.classList.remove('mini');
    stage(root, main, page);
    hydrateAgent(root);
    const form = root.querySelector('form'),
      input = form.elements.message;
    const status = form.querySelector('.agent-status');
    const expand = () => {
      root.classList.add('open');
      if (!logged) react('think');
    };
    const resolvePlace = askPlace(form, area, state.profile, cities);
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
      if (
        page === 'direitos' &&
        !['Piso salarial', 'Plano de carreira'].includes(t) &&
        (t === 'Recentes' || TYPES.includes(t))
      ) {
        state.filters.content =
          t === 'Recentes' ? { city: '', state: '', country: '' } : { type: t };
        state.catalogPage = 1;
        await render({ resetScroll: true });
        return;
      }
      const value =
        t === 'Ler edital'
          ? 'Explique os requisitos deste edital.'
          : t === 'Piso salarial'
            ? 'Qual é o piso salarial docente vigente na minha região? Cite a fonte oficial.'
            : t === 'Plano de carreira'
              ? 'Quais são os planos de carreira para professores na minha região? Compare as redes e cite fontes oficiais.'
              : t === 'Vagas privadas'
                ? 'Busque vagas privadas para professores na minha região.'
                : t === 'Concursos abertos'
                  ? 'Busque concursos públicos para professores com inscrições abertas na minha região.'
                  : t;
      draw(intent(t, fallback), true, value);
      root.querySelector('textarea[name=message]').focus();
      if (t === 'Ler edital') root.querySelector('[data-reader]')?.setAttribute('open', '');
    };
    for (const b of root.querySelectorAll('.dock-hints button'))
      b.onclick = () => suggest(b.textContent);
    const job = main.querySelector('[data-job-prompt]');
    if (job)
      job.onsubmit = (e) => {
        e.preventDefault();
        if (form.dataset.busy) return;
        const kind = job.dataset.jobPrompt;
        const criteria = job.elements.subject.value.trim();
        const prompt =
          (kind === 'jobs'
            ? 'Busque vagas privadas para professores, com contato e link de candidatura'
            : 'Busque concursos públicos para professores, com prazo e link do edital') +
          (criteria ? ' — ' + criteria : '') +
          '.';
        const consent = form.elements.consent?.checked;
        root.classList.remove('mini');
        draw(kind, true, prompt);
        const next = root.querySelector('form');
        if (!logged) {
          root.querySelector('.dock-body a')?.focus();
          return;
        }
        if (consent) {
          next.elements.consent.checked = true;
          next.requestSubmit();
        } else {
          next.elements.consent.focus({ preventScroll: true });
          const body = next.querySelector('.dock-body');
          body.scrollTop = body.scrollHeight;
          next.querySelector('.agent-status').textContent =
            'Confira a pergunta e autorize a consulta para enviar.';
        }
      };
    form.onsubmit = async (e) => {
      e.preventDefault();
      e.stopPropagation();
      expand();
      if (!logged || !state.memberUser || form.dataset.busy) return;
      const text = input.value.trim();
      if (text.length < 2) {
        status.textContent = 'Escreva uma pergunta com pelo menos dois caracteres.';
        return;
      }
      const documentSelected = !!form.querySelector('[data-use]')?.checked;
      const quick = portalGuide({ area, message: text, document: documentSelected });
      if (quick) {
        portalReply(form, area, text, quick);
        react('smile');
        return;
      }
      const target = form.querySelector('[data-use]')?.checked ? area : intent(text, area);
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
          place =
            /\b(em|de|regiao|cidade|perto|escolas|noticias|vagas|concursos|piso|carreira)\b/.test(
              query,
            )
              ? /na minha regiao/.test(query) && !/\bem [a-z]+/.test(query)
                ? {}
                : await region(text)
              : {};
        if (!form.isConnected) return;
        const loc = await resolvePlace(text, { ...filters, ...place }, place);
        if (!form.isConnected) return;
        form.elements.city.value = loc.state ? loc.city || '' : '';
        form.elements.state.value = loc.state || '';
        if (
          page === 'trabalhos' &&
          /escolas?|radar/.test(query) &&
          !/(vagas?|concursos?|emprego|contrat|particulares|privadas)/.test(query) &&
          loc.state
        ) {
          state.filters.school = {
            scope: loc.city ? 'city' : 'state',
            city: loc.city || '',
            state: loc.state,
            submitted: true,
            page: 1,
          };
          if (id && id !== 'radar') location.hash = '#/trabalhos/radar';
          else render({ resetScroll: true });
          return;
        }
        if (page === 'direitos' && ['news', 'law'].includes(area)) {
          const type =
            TYPES.find((t) => query.includes(normalize(t))) ||
            (/\b(leis|legislacoes)\b/.test(query) ? 'Legislação' : undefined);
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
              new RegExp('\\b' + normalize(t) + '\\b').test(query),
            );
            state.filters.content = {
              ...place,
              ...(level ? { level } : {}),
              ...(scope ? { scope } : {}),
              ...(type ? { type } : {}),
              ...(match ? { q: match[1].slice(0, 80) } : {}),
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
            if (
              /^(filtr|mostr|exib|traga|quero ver|noticia|legisla|recentes|aplique|ver |buscar no catalogo)|\bfiltro\b/.test(
                query,
              ) &&
              !/resum|explique|pesqui|analise/.test(query)
            ) {
              input.value = '';
              root.classList.remove('open');
              toast('Filtro aplicado ao catálogo.');
              return;
            }
          }
        }
        if (!form.elements.consent.checked) {
          status.textContent = 'Autorize o envio da pergunta ao Google antes de consultar a IA.';
          form.elements.consent.focus({ preventScroll: true });
          const panel = form.querySelector('.dock-body');
          panel.scrollTop = panel.scrollHeight;
          return;
        }
        if (!state.config.ai?.interactive) throw Error('Consultas de IA indisponíveis no momento.');

        react('think');
        await submitAgent(form, article);
        const feedback = form.querySelector('.agent-mascot').dataset.state;
        react(
          feedback === 'found'
            ? area === 'jobs' || area === 'contests'
              ? 'five'
              : 'thumbs'
            : 'sad',
        );
        const list = form.querySelector('.agent-turns');
        const last =
          list.querySelector('[data-agent-answer]:last-of-type') || list.lastElementChild;
        if (last)
          form.querySelector('.dock-body').scrollTop =
            last.getBoundingClientRect().top - list.getBoundingClientRect().top;
      } catch (err) {
        status.textContent = err.message;
        react('sad');
      }
    };
    refreshIcons();
  }
  draw(fallback);
}
