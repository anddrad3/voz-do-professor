import './relatos.css';
import { enabled } from '../api.js';
import { GRUPOS } from './relato-form.js';

const ESTADOS = { AC: 'Acre', AL: 'Alagoas', AP: 'Amapá', AM: 'Amazonas', BA: 'Bahia', CE: 'Ceará', DF: 'Distrito Federal', ES: 'Espírito Santo', GO: 'Goiás', MA: 'Maranhão', MT: 'Mato Grosso', MS: 'Mato Grosso do Sul', MG: 'Minas Gerais', PA: 'Pará', PB: 'Paraíba', PR: 'Paraná', PE: 'Pernambuco', PI: 'Piauí', RJ: 'Rio de Janeiro', RN: 'Rio Grande do Norte', RS: 'Rio Grande do Sul', RO: 'Rondônia', RR: 'Roraima', SC: 'Santa Catarina', SP: 'São Paulo', SE: 'Sergipe', TO: 'Tocantins' };
const PALAVRAS_POR_MINUTO = 150;

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const traco = (d, t = 18) => `<svg class="vz-i${t}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const T = {
  oculto: '<path d="M10.7 5.1A10.7 10.7 0 0 1 21.9 11.7a1 1 0 0 1 0 .7 10.7 10.7 0 0 1-1.4 2.5M14.1 14.2a3 3 0 0 1-4.2-4.2M17.5 17.5A10.7 10.7 0 0 1 2.1 12.3a1 1 0 0 1 0-.7 10.7 10.7 0 0 1 4.4-5.1M2 2l20 20"/>',
  pessoa: '<circle cx="12" cy="8" r="5"/><path d="M20 21a8 8 0 0 0-16 0"/>',
  salvar: '<path d="m19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16z"/>',
  copiar: '<rect width="14" height="14" x="8" y="8" rx="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/>',
  direita: '<path d="M5 12h14M12 5l7 7-7 7"/>',
  esquerda: '<path d="M19 12H5M12 19l-7-7 7-7"/>',
  mais: '<path d="M5 12h14M12 5v14"/>'
};

const registros = new Map();
const quando = (r) => [r.firstPublishedAt, r.updatedAt, r.sourceDate].find((d) => d && Number.isFinite(Date.parse(d)));
const dia = (d) => new Date(/^\d{4}-\d\d-\d\d$/.test(d) ? d + 'T12:00:00' : d);
function faz(d) {
  const meia = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate());
  const n = Math.round((meia(new Date()) - meia(dia(d))) / 864e5);
  if (n <= 0) return 'hoje';
  if (n === 1) return 'ontem';
  if (n < 30) return `há ${n} dias`;
  if (n < 365) { const m = Math.floor(n / 30); return m === 1 ? 'há 1 mês' : `há ${m} meses`; }
  const a = Math.floor(n / 365);
  return a === 1 ? 'há 1 ano' : `há ${a} anos`;
}
const autoria = (r) => (r.anonymous || !r.author ? 'Relato anônimo' : r.author);
const lugar = (r) => [r.city, r.city ? r.state : ESTADOS[r.state] || r.state].filter(Boolean).join(', ');
const minutos = (r) => `${Math.max(1, Math.round(r.body.split(/\s+/).length / PALAVRAS_POR_MINUTO))} min`;
const gruposDe = (r) => GRUPOS.flatMap(([, lista], i) => (lista.some((c) => (r.categories || []).includes(c)) ? [i] : []));
const temas = (r) => ((r.categories || []).length ? `<div class="vz-temas">${r.categories.map((c) => `<span>${esc(c)}</span>`).join('')}</div>` : '');
const origem = (r) => {
  const d = quando(r);
  return `<div class="vz-origem">${traco(r.anonymous || !r.author ? T.oculto : T.pessoa, 15)}<span>${esc(autoria(r))}</span>${lugar(r) ? `<span>${esc(lugar(r))}</span>` : ''}${d ? `<time datetime="${esc(d)}">${faz(d)}</time>` : ''}</div>`;
};

/* A onda sai do texto: palavra longa sobe, vírgula e ponto baixam, parágrafo novo é silêncio. */
function onda(texto, n) {
  const sons = [...texto.matchAll(/[\p{L}\d]+|[.!?…]+|[,;:]|\n+/gu)].map(([t], i, todos) => [
    /^\n/.test(t) ? 0.03 : /^[.!?…]/.test(t) ? 0.1 : /^[,;:]/.test(t) ? 0.24 : Math.min(1, 0.2 + t.length * 0.085), todos[i].index]);
  if (!sons.length) return '';
  const barras = Array.from({ length: n }, (_, i) => {
    const a = Math.floor((i * sons.length) / n);
    const fatia = sons.slice(a, Math.max(a + 1, Math.floor(((i + 1) * sons.length) / n)));
    const alturas = fatia.map((s) => s[0]);
    const menor = Math.min(...alturas);
    const alto = menor <= 0.1 ? menor + 0.08 : Math.max(...alturas);
    const h = Math.max(2, alto * 92);
    return `<path data-c="${fatia[0][1]}" d="M${i * 6 + 3} ${(50 - h / 2).toFixed(1)}v${h.toFixed(1)}"/>`;
  });
  return `<svg class="vz-onda" viewBox="0 0 ${n * 6} 100" preserveAspectRatio="none" aria-hidden="true" data-vz-onda>${barras.join('')}</svg>`;
}
const voz = (r,n) => !enabled('audio')?'':`<div class="vz-voz"><button type="button" class="vz-play" data-vz-ouvir aria-label="Ouvir ${esc(r.title)}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4.2v15.6a1 1 0 0 0 1.5.9l13-7.8a1 1 0 0 0 0-1.7l-13-7.8A1 1 0 0 0 7 4.2z"/></svg><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 4h4v16H6zM14 4h4v16h-4z"/></svg></button>${onda(r.body, n)}<span class="vz-tempo">${minutos(r)}</span></div>`;
const salvar = (r, favoritos, classe, rotulo = '') => {
  if(!enabled('favorites'))return '';
  const sim = !!favoritos?.has(r.id);
  return `<button type="button" class="${classe}" data-action="favorite" data-id="${esc(r.id)}" aria-pressed="${sim}"${rotulo ? '' : ` aria-label="${sim ? 'Remover dos' : 'Adicionar aos'} favoritos"`}>${traco(T.salvar)}${rotulo}</button>`;
};

export function relatoCard(r, { destaque = false, favoritos, novo = false } = {}) {
  registros.set(String(r.id), {...r});
  return `<article class="vz-card${destaque ? ' vz-destaque' : ''}" data-record="${esc(r.id)}" data-vz-relato="${esc(r.id)}" data-vz-grupos="${gruposDe(r).join(' ')}"${novo ? ' data-novo' : ''}>
    ${origem(r)}
    <h3><a href="#/detalhe/${encodeURIComponent(r.id)}">${esc(r.title)}</a></h3>
    <p class="vz-trecho">${esc(r.body.replace(/\s+/g, ' ').slice(0, 420))}</p>
    ${temas(r)}
    ${voz(r, destaque ? 116 : 46)}
    <div class="vz-rodape"><span class="vz-ler" aria-hidden="true">Ler relato${traco(T.direita, 15)}</span><button type="button" class="vz-botao" data-action="share" data-id="${esc(r.id)}">Compartilhar</button>${salvar(r, favoritos, 'vz-salvar')}</div>
    ${novo ? `<span class="vz-cursor" aria-hidden="true"><svg viewBox="0 0 23 29"><path d="M3 2l17 12-8 1.5L8 23z" fill="currentColor" stroke="#fff" stroke-width="1.3"/></svg><b>${esc(r.anonymous || !r.author ? 'Anônimo' : r.author)}</b></span>` : ''}
  </article>`;
}

export function relatosMural(lista, { favoritos, novo } = {}) {
  registros.clear();
  const usados = GRUPOS.map(([nome], i) => [nome, i]).filter(([, i]) => lista.some((r) => gruposDe(r).includes(i)));
  return `<section class="vz" data-vz-mural>
  ${usados.length > 1 ? `<div class="vz-filtros" role="group" aria-label="Filtrar relatos por tema"><button type="button" data-vz-filtro="" aria-pressed="true">Todos</button>${usados.map(([nome, i]) => `<button type="button" data-vz-filtro="${i}" aria-pressed="false">${esc(nome)}</button>`).join('')}</div>` : ''}
  <div class="vz-mural">${lista.map((r, i) => relatoCard(r, { destaque: i === 0, favoritos, novo: r.id === novo })).join('')}</div>
</section>`;
}

/* Frases com a posição de cada uma no texto, para a onda e a leitura andarem juntas. */
function frasesDe(texto) {
  return [...texto.matchAll(/[^.!?…\n]+[.!?…]*["”’)]*/g)].filter((m) => m[0].trim()).map((m) => ({ texto: m[0], inicio: m.index }));
}

export function relatoLeitura(r, { outros = [], favoritos } = {}) {
  registros.clear();
  registros.set(String(r.id), {...r});
  let n = 0;
  const texto = r.body.split(/\n+/).filter((p) => p.trim())
    .map((p) => `<p>${frasesDe(p).map((f) => `<span data-vz-frase="${n++}">${esc(f.texto)}</span>`).join('')}</p>`).join('');
  const comuns = (o) => (o.categories || []).filter((c) => (r.categories || []).includes(c)).length * 10 + gruposDe(o).filter((g) => gruposDe(r).includes(g)).length;
  const parecidos = outros.filter((o) => o.id !== r.id && comuns(o)).sort((a, b) => comuns(b) - comuns(a)).slice(0, 2);
  const d = quando(r);
  return `<div class="vz" data-vz-relato="${esc(r.id)}">
  <a class="vz-volta" href="#/voz" data-action="back">${traco(T.esquerda)}Voltar</a>
  <article class="vz-leitura">
    <header class="vz-topo">${origem(r)}<h1>${esc(r.title)}</h1>${voz(r, 116)}</header>
    <div class="vz-texto">${texto}</div>
    <aside class="vz-ficha">
      <div><strong>${r.anonymous || !r.author ? 'Relato publicado anonimamente' : esc(r.author)}</strong>${[lugar(r) && esc(lugar(r)), d && dia(d).toLocaleDateString('pt-BR', { day: 'numeric', month: 'long', year: 'numeric' })].filter(Boolean).join('<br>')}</div>
      ${temas(r)}
      <div class="vz-acoes"><button type="button" class="vz-botao" data-action="share" data-id="${esc(r.id)}">Compartilhar</button>${salvar(r, favoritos, 'vz-botao', 'Salvar')}<button type="button" class="vz-botao" data-action="citation" data-id="${esc(r.id)}">${traco(T.copiar)}Citar</button></div>
      <small>Referência para remoção ou correção: ${esc(r.id)}. <a href="#/perfil/envios">Meus envios e retirada de autorização</a></small>
    </aside>
  </article>
  <div class="vz-convite"><div><h2>Viveu algo parecido?</h2><p>Seu relato também pode ajudar outros professores.</p></div><a class="vz-botao" href="#/voz/novo">${traco(T.mais)}Adicionar relato</a></div>
  ${parecidos.length ? `<div class="vz-mais"><h2>Relatos com temas próximos</h2><div class="vz-mural">${parecidos.map((o) => relatoCard(o, { favoritos })).join('')}</div></div>` : ''}
</div>`;
}

/* Leitura em voz alta, com a voz do próprio navegador. */
let atual = null; // { id, frases, i, senha }
const telas = (id) => [...document.querySelectorAll('[data-vz-relato]')].filter((el) => el.dataset.vzRelato === String(id));
const proprios = (tela, sel) => [...tela.querySelectorAll(sel)].filter((el) => el.closest('[data-vz-relato]') === tela);

function pinta(id, ate, frase = -1) {
  telas(id).forEach((tela) => {
    proprios(tela, '.vz-onda path').forEach((b) => b.classList.toggle('dito', +b.dataset.c < ate));
    proprios(tela, '[data-vz-frase]').forEach((s) => s.classList.toggle('agora', +s.dataset.vzFrase === frase));
  });
}
function botao(id, tocando) {
  telas(id).forEach((tela) => {
    tela.toggleAttribute('data-tocando', tocando);
    proprios(tela, '[data-vz-ouvir]').forEach((b) => b.setAttribute('aria-label', `${tocando ? 'Pausar' : 'Ouvir'} ${registros.get(id).title}`));
  });
}
export function pararRelato() {
  if (!atual) return;
  const { id } = atual;
  atual = null;
  window.speechSynthesis?.cancel();
  botao(id, false);
}
function tocar(id, i = 0) {
  if (!('speechSynthesis' in window)) return;
  window.dispatchEvent(new Event('voz-story-audio'));
  pararRelato();
  const r = registros.get(id);
  if (!r)return;
  const frases = frasesDe(r.body);
  const vez = { id, i };
  atual = vez;
  botao(id, true);
  const fala = () => {
    if (atual !== vez) return;
    const f = frases[vez.i];
    if (!f) { atual = null; botao(id, false); pinta(id, 0); r.vzPausa = 0; return; }
    r.vzPausa = vez.i;
    const u = new SpeechSynthesisUtterance(f.texto.trim());
    u.lang = 'pt-BR';
    const local = speechSynthesis.getVoices().find((v) => /^pt[-_]BR/i.test(v.lang));
    if (local) u.voice = local;
    pinta(id, f.inicio + 1, vez.i);
    u.onboundary = (e) => atual === vez && pinta(id, f.inicio + e.charIndex + 1, vez.i);
    u.onend = () => { if (atual === vez) { vez.i += 1; fala(); } };
    u.onerror = () => { if (atual === vez) pararRelato(); };
    speechSynthesis.speak(u);
  };
  fala();
}

document.addEventListener('click', (e) => {
  const tela = e.target.closest?.('[data-vz-relato]');
  if (tela && e.target.closest('[data-vz-ouvir]')) {
    const id = tela.dataset.vzRelato;
    if (atual?.id === id) pararRelato(); else tocar(id, registros.get(id).vzPausa || 0);
    return;
  }
  const svg = tela && e.target.closest('[data-vz-onda]');
  if (svg) { // tocar num ponto da onda começa a leitura dali
    const caixa = svg.getBoundingClientRect();
    const barras = svg.children;
    const c = +barras[Math.min(barras.length - 1, Math.max(0, Math.floor(((e.clientX - caixa.left) / caixa.width) * barras.length)))].dataset.c;
    const frases = frasesDe(registros.get(tela.dataset.vzRelato).body);
    tocar(tela.dataset.vzRelato, Math.max(0, frases.findLastIndex((f) => f.inicio <= c)));
    return;
  }
  const filtro = e.target.closest?.('[data-vz-filtro]');
  if (filtro) {
    const mural = filtro.closest('[data-vz-mural]');
    const g = filtro.dataset.vzFiltro;
    mural.querySelectorAll('[data-vz-filtro]').forEach((b) => b.setAttribute('aria-pressed', b === filtro));
    mural.querySelector('.vz-mural').toggleAttribute('data-filtrado', g !== '');
    mural.querySelectorAll('.vz-card').forEach((c) => { c.hidden = g !== '' && !c.dataset.vzGrupos.split(' ').includes(g); });
  }
});
window.addEventListener('voz-general-audio', pararRelato);
window.addEventListener('hashchange', pararRelato);
window.addEventListener('pagehide', pararRelato);
