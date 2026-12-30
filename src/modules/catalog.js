import {simpleLanguage} from '../../shared/editorial-review.js';
import { canReadSnapshot } from './vault-snapshot.js';
import { api, loadRecords, state, enabled, locationFilters } from '../api.js';
import { assistantPanel } from './assistant.js';
import {
  h,
  icon,
  heading,
  recordCards,
  viewCounter,
  empty,
  field,
  select,
  notice,
  fmtDate,
  money,
  external,
  demo,
  download,
  toast,
  detailUrl,
  viewControls,
  publicationAge,
  recordImage,
  categoryLabel,
} from '../ui.js';
export const TYPES = ['Notícia', 'Legislação', 'Piso salarial', 'Plano de carreira'];
export const LEVELS = [
  'Educação Infantil',
  'Ensino Fundamental',
  'Ensino Médio',
  'Ensino Superior',
  'Todos',
];
export const STATES =
  'AC AL AP AM BA CE DF ES GO MA MT MS MG PA PB PR PE PI RJ RN RS RO RR SC SP SE TO'.split(' ');
export const OPPORTUNITY_TYPES = [
  'Concurso público',
  'Processo simplificado',
  'Seleção privada',
  'Cadastro de reserva',
];
const uniq = (items, key) => [...new Set(items.map((i) => i[key]).filter(Boolean))].sort();
const catalogPages = new Map();
import {tail,observeTail} from './continuation.js';
let searchItems=[];
export function continueCatalog(main){
 const grid=main.querySelector('[data-catalog-results]');
 if(!grid)return;
 const kind=grid.dataset.catalogResults;
 const found=searchItems;
 observeTail(main,async next=>{
   const result=kind==='search'?{items:found.slice((next-1)*24,next*24),pages:Math.ceil(found.length/24),total:found.length}:await catalog(kind,next);
   const html=recordCards(result.items,state);
   return {...result,html,onAdd(nodes){
     state.currentItems.push(...result.items);
     for(const node of nodes)if(!enabled('citations'))node.querySelectorAll('[data-action=citation]').forEach(b=>b.hidden=true);
     import('./portal.js').then(({refreshDiscussion})=>refreshDiscussion(main,null,nodes));
   }};
 });
}
export async function globalSearch(query) {
  const groups = await Promise.all(
    ['content', 'school', 'opportunity', 'survey', 'story'].map((kind) =>
      loadRecords(kind, { q: query }),
    ),
  );
  const items = groups.flat(); searchItems=items; state.currentItems=items.slice(0,24);
  return (
    heading(
      'Busca na plataforma',
      `Resultados para “${query}”`,
      '',
    ) +
    `${viewControls(state)}<div class="masonry" data-catalog-results="search">${
      items.length
        ? recordCards(
            items.slice(((state.catalogPage || 1) - 1) * 24, (state.catalogPage || 1) * 24),
            state,
          )
        : empty()
    }</div>${resultCount(items.length, Math.min(24, Math.max(0, items.length - ((state.catalogPage || 1) - 1) * 24)))}${tail(state.catalogPage || 1, Math.ceil(items.length / 24), 'search')}`
  );
}
const countryNames = {
  BR: 'Brasil',
  GB: 'Reino Unido',
  US: 'Estados Unidos',
  PT: 'Portugal',
  CA: 'Canadá',
  AU: 'Austrália',
  IN: 'Índia',
  FR: 'França',
  DE: 'Alemanha',
  ES: 'Espanha',
  ZZ: 'Não identificado',
  GLOBAL: 'Internacional / remoto',
};
function resultCount(total, shown) {
  return `<p class="catalog-count small-text muted" role="status">${total} ${total === 1 ? 'resultado' : 'resultados'} · ${shown} exibidos</p>`;
}

export async function catalog(kind,more) {
  const { network, ...catalogFilters } = locationFilters(kind);
  if (catalogFilters.level === 'Todos') catalogFilters.level = '';
  let filtered, total, page, pages;
  if (kind === 'content') {
    const params = new URLSearchParams(
      Object.entries(catalogFilters).filter(
        ([k, v]) => ['q', 'country', 'state', 'city', 'type', 'scope', 'level'].includes(k) && v,
      ),
    );
    params.set('page', String(more||1));
    const key = params.toString();
    let cached = catalogPages.get(key);
    if (!cached || cached.until < Date.now()) {
      cached = { until: Date.now() + 60000, promise: api('/catalog/content?' + key) };
      if (catalogPages.size > 10) catalogPages.clear();
      catalogPages.set(key, cached);
      cached.promise.catch(() => catalogPages.delete(key));
    }
    const result = await cached.promise;
    filtered = result.items;
    total = result.total;
    page = result.page;
    pages = result.pages;
    filtered.forEach((r) => state.records.set(r.id, r));
  } else {
    let result = await loadRecords(kind, catalogFilters);
    if (kind === 'opportunity' && location.hash.startsWith('#/trabalhos/'))
      result = result.filter(r => ['Seleção privada','Cadastro de reserva'].includes(r.type));
    total = result.length;
    pages = Math.ceil(total / 24);
    page = Math.min(more||1, Math.max(1, pages));
    filtered = result.slice((page - 1) * 24, page * 24);
  }
  if(more)return {items:filtered,total,pages};
  state.currentItems = filtered;
  const titles = {
    content: [
      'Conhecimento e autonomia',
      'Direitos e Notícias',
      'Fontes, explicações e contexto para acompanhar a profissão.',
    ],
    school: [
      'Conexões no território',
      'Radar de Escolas',
      'Encontre instituições de ensino na sua região e conheça seus canais oficiais.',
    ],
    opportunity: [
      'Novos caminhos',
      'Oportunidades',
      'Concursos, seleções e cadastros de reserva para a sua trajetória.',
    ],
    contests: [
      'Seleções na educação',
      'Concursos públicos',
      'Comunicados de fontes oficiais. Confirme prazos e inscrições no edital; a cobertura do catálogo é parcial.',
    ],
  };
  let out = heading(
    ...titles[kind],
    kind === 'opportunity' && enabled('calendar')
      ? `<button class="button" data-action="calendar-toggle">${icon('calendar-days')}${state.showCalendar ? 'Ver cards' : 'Calendário'}</button>`
      : '',
  );
  const filters = state.filters[kind] || {};
  const remaining = Object.entries(filters)
    .filter(([key, value]) => value && key !== 'recent' && !(kind === 'content' && key === 'type' && TYPES.includes(value) && enabled('ai') && enabled('agent')))
    .map(([, value]) => value);
  if (remaining.length)
    out += `<button class="chip" data-action="clear-filters" data-kind="${kind}">${h(remaining.join(' · '))} ×</button>`;
  if (kind === 'opportunity' && enabled('calendar') && state.showCalendar)
    out += calendar(filtered);
  if (kind === 'opportunity' && enabled('calendar'))
    out += '<button class="button small" data-action="export-calendar">Exportar calendário (.ics)</button>';
  out += `${viewControls(state)}<div class="masonry" data-catalog-results="${kind}">${filtered.length ? recordCards(filtered, state) : empty()}</div>${resultCount(total,filtered.length)}${tail(page, pages, kind)}`;
  return out;
}
function calendar(items) {
  const today = new Date(),
    month = new Date(today.getFullYear(), today.getMonth() + state.calendarOffset, 1);
  const first = month.getDay(),
    days = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  let cells = Array.from({ length: first }, () => '<div class="day"></div>');
  for (let d = 1; d <= days; d++) {
    const date = `${month.getFullYear()}-${String(month.getMonth() + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    const events = items.flatMap((r) =>
      [
        ['opens', 'Abertura'],
        ['closes', 'Encerramento'],
        ['examDate', 'Prova'],
      ]
        .filter(([key]) => r[key] === date)
        .map(([, name]) => ({ r, name })),
    );
    cells.push(
      `<div class="day"><span>${d}</span>${events.map(({ r, name }) => `<a class="event" href="${detailUrl(r)}">${h(name)}: ${h(r.title)}</a>`).join('')}</div>`,
    );
  }
  return `<div class="section-title"><button class="icon-button" data-action="month-prev" aria-label="Mês anterior">${icon('chevron-left')}</button><h2>${h(month.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' }))}</h2><button class="icon-button" data-action="month-next" aria-label="Próximo mês">${icon('chevron-right')}</button></div><div class="calendar">${['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'].map((day) => `<div class="weekday">${day}</div>`).join('')}${cells.join('')}</div>`;
}
export async function detail(id) {
  let r,
    localCopy = false;
  const historyRequest = api(`/history/${encodeURIComponent(id)}`).catch(() => []);
  try {
    r = await api(`/record/${encodeURIComponent(id)}`);
  } catch (error) {
    r = state.savedRecords.find((r) => r.id === id && r.kind !== 'story');
    if (!canReadSnapshot(r, enabled)) throw error;
    localCopy = true;
  }
  state.records.set(r.id, r);
  if (r.kind === 'survey') return null;
  const back = { content: 'direitos', school: 'radar', opportunity: 'oportunidades', story: 'voz' }[
    r.kind
  ];
  let details = '';
  const dl = (pairs) =>
    `<dl class="detail-list">${pairs.map(([k, v]) => `<div><dt>${h(k)}</dt><dd>${h(v)}</dd></div>`).join('')}</dl>`;
  if (r.kind === 'content') {
    details +=
      simpleLanguage(r)
        ? `<div class="card accent-block"><h3>Em linguagem simples</h3><p>${h(r.summary)}</p></div>`
        : '';
    if (r.type === 'Piso salarial')
      details += dl([
        ['Valor', money(r.salary)],
        ['Ano de referência', r.year || 'Aguardando curadoria'],
        ['Jornada de referência', r.hours ? `${r.hours}h semanais` : 'Não informada'],
      ]);
    if (r.type !== 'Notícia')
      details += `<h3>Mudanças na norma</h3>${r.history?.length ? `<div class="timeline">${r.history.map((i) => `<div><small>${fmtDate(i.date)}</small><p>${h(i.description)}</p>${external(i.sourceUrl, 'Fonte da alteração')}</div>`).join('')}</div>` : '<p>Consulte o texto atualizado e a situação da norma na fonte oficial. A ausência de mudanças aqui não comprova vigência.</p>'}`;
  }
  if (r.kind === 'opportunity')
    details +=
      dl([
        ['Modalidade', r.type],
        ['Disciplina', r.discipline],
        ['Município', `${r.city} / ${r.state}`],
        ['Nível de ensino', r.level],
        ['Escolaridade', r.education],
        ['Remuneração', money(r.salary)],
        ['Jornada', r.hours ? `${r.hours}h semanais` : 'Não informada'],
        ['Inscrições', `${fmtDate(r.opens)} a ${fmtDate(r.closes)}`],
        ['Data de prova', fmtDate(r.examDate)],
        ['Situação', r.situation || r.stage],
      ]) +
      `<h3>Requisitos</h3><p>${h(r.requirements)}</p><h3 style="margin-top:20px">Documentação</h3><p>${h(r.documents || 'Confira a documentação no edital.')}</p><div class="form-actions">${external(r.sourceUrl, 'Edital oficial')}${external(r.registrationUrl, 'Página de inscrição')}${enabled('calendar') ? `<button class="button" data-action="export-calendar" data-id="${h(r.id)}">${icon('calendar-plus')}Salvar prazos</button>` : ''}</div>`;
  const revisions = localCopy ? [] : await historyRequest;
  const editorial = `<div class="card thread-reply"><h3>Fonte e responsabilidade editorial</h3><p>${h(r.sourceName || 'Fonte não informada')}</p><p>Data da fonte: ${fmtDate(r.sourceDate)}${r.checkedAt ? `<br>Última consulta automática: ${fmtDate(r.checkedAt)}` : ''}<br>${h(r.automatic ? r.attribution : r.reviewer || 'Demonstração — sem validação humana')}<br>${h(r.locationBasis || '')}</p><div class="form-actions">${external(r.sourceUrl, 'Conferir fonte original')}</div><details><summary>Histórico de revisões</summary>${revisions.length ? revisions.map((v) => `<div class="timeline"><small>${fmtDate(v.date)} · ${h(v.reviewer)}</small><p>${h(v.summary || v.title)}</p>${external(v.sourceUrl, 'Fonte desta revisão')}</div>`).join('') : '<p class="small-text muted">Sem revisões publicadas.</p>'}</details></div>`;
  if(r.kind==='story'){
    const {relatoLeitura}=await import('./relatos.js');
    const outros=await loadRecords('story').catch(()=>[]);
    return `<div class="detail-board">${relatoLeitura(r,{outros,favoritos:state.favorites})}${viewCounter(r)}<div class="publication-thread">${editorial}</div></div>`;
  }
  return `${localCopy ? notice('Cópia da sua conta. A publicação está indisponível no catálogo. Confira datas, vigência e condições na fonte original.') : ''}<div class="detail-board"><a class="button ghost small" href="#/${back}" data-action="back" style="margin-bottom:24px">${icon('arrow-left')}Voltar</a><div class="publication-thread"><article class="card"><div class="meta">${demo(r)}<span class="tag">${h(categoryLabel(r))}</span><span>${h(r.city ? `${r.city} / ${r.state}` : countryNames[r.country] || 'Localidade não informada')}</span></div><h1>${h(r.title)}</h1>${publicationAge(r)}${viewCounter(r)}${recordImage(r)}${r.excerpt ? `<blockquote class="excerpt"><p>${h(r.excerpt)}</p><cite>${h(r.excerptCredit)}</cite></blockquote>` : ''}<p class="body">${h(r.body)}</p><div class="form-actions">${enabled('favorites') ? `<button class="button" data-action="favorite" data-id="${h(r.id)}" aria-pressed="${state.favorites.has(r.id)}">${icon('bookmark')}${state.favorites.has(r.id) ? 'Salvo' : 'Salvar'}</button>` : ''}${enabled('audio') ? `<button class="button" data-action="audio" data-id="${h(r.id)}">${icon('play')}Ouvir</button><button class="button" data-action="speed" aria-label="Velocidade da leitura">1×</button>` : ''}${r.kind==='content'&&!localCopy?`<button class="button" data-action="share" data-id="${h(r.id)}">${icon('share')}Compartilhar</button>`:''}<button class="button" data-action="citation" data-id="${h(r.id)}">${icon('copy')}Citar</button></div></article>${details ? `<div class="card thread-reply">${details}</div>` : ''}${editorial}</div></div>`;
}
export function exportCalendar(items) {
  const esc = (s) =>
    String(s || '')
      .replaceAll('\\', '\\\\')
      .replaceAll('\n', '\\n')
      .replaceAll(',', '\\,')
      .replaceAll(';', '\\;');
  const events = items.flatMap((r) =>
    [
      ['opens', 'Abertura das inscrições'],
      ['closes', 'Encerramento das inscrições'],
      ['examDate', 'Prova'],
    ]
      .filter(([key]) => r[key])
      .map(([key, label]) => {
        const end = new Date(r[key] + 'T12:00:00Z');
        end.setUTCDate(end.getUTCDate() + 1);
        return [
          'BEGIN:VEVENT',
          `UID:${r.id}-${key}@voz-do-professor`,
          `DTSTAMP:${new Date()
            .toISOString()
            .replace(/[-:]/g, '')
            .replace(/\.\d{3}/, '')}`,
          `DTSTART;VALUE=DATE:${r[key].replaceAll('-', '')}`,
          `DTEND;VALUE=DATE:${end.toISOString().slice(0, 10).replaceAll('-', '')}`,
          `SUMMARY:${esc(label + ' · ' + r.title)}`,
          `DESCRIPTION:${esc((r.demo ? 'DEMONSTRAÇÃO. ' : '') + r.sourceUrl)}`,
          'END:VEVENT',
        ].join('\r\n');
      }),
  );
  download(
    'voz-do-professor-prazos.ics',
    [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//Voz do Professor//Prazos//PT-BR',
      ...events,
      'END:VCALENDAR',
    ].join('\r\n'),
    'text/calendar;charset=utf-8',
  );
}
