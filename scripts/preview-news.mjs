// node scripts/preview-news.mjs public-content.json report.html
// Offline only. Input must be a public /api/records/content export.
import { readFileSync, writeFileSync } from 'node:fs';
import { reviewNews } from '../server/modules/news-relevance.js';
import { minimumScore } from '../server/modules/news-topics.js';

const [input, output] = process.argv.slice(2);
if (!input || !output?.endsWith('.html'))
  throw Error('Informe um catálogo público JSON e um destino .html novo.');
const items = JSON.parse(readFileSync(input, 'utf8'));
const h = (value) =>
  String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
const rows = items
  .filter((r) => r.status === 'published' && !r.demo)
  .flatMap((r) => {
    const decision = reviewNews(r);
    if (!decision) return [];
    const { reason, terms, score, educational } = decision;
    const change = (r.tags || []).some((t) => /^educa[cç][aã]o$/i.test(t.trim())) !== educational;
    const link = URL.canParse(r.sourceUrl) ? new URL(r.sourceUrl) : null;
    const title =
      link?.protocol === 'https:' && !link.username && !link.password
        ? `<a href="${h(link.href)}" target="_blank" rel="noopener noreferrer">${h(r.title)} ↗</a>`
        : h(r.title);
    return [
      `<article data-score="${score}"><b>${score}</b><div><small>${h(r.sourceName)} · ${h(r.sourceDate?.split('-').reverse().join('/'))}</small>
    <h2>${title}</h2><p>${h(reason)}${terms.length ? ' · ' + h(terms.join(' + ')) : ''}</p>
    ${change ? `<small class="tag">${educational ? 'Adicionar' : 'Retirar'} tag Educação</small>` : ''}</div><strong></strong></article>`,
    ];
  });
const html = `<!DOCTYPE html><html lang="pt-BR"><meta name="color-scheme" content="light dark"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Curadoria · Voz do Professor</title>
<style>
*{box-sizing:border-box}body{margin:auto;max-width:960px;padding:28px 4% 64px;font:16px/1.45 system-ui;color:#171f31;background:#faf9f6;--red:#b90826;--line:#dcdde0;--muted:#545d6a;--surface:white;--green:#166447}
header{border-top:5px solid var(--red);padding-top:22px}header b{color:var(--red);letter-spacing:.13em;font-size:.8rem}h1{font-size:clamp(28px,4vw,42px);letter-spacing:-.04em;margin:12px 0 0}
p{margin:4px 0;color:var(--muted)}section{background:var(--surface);margin:22px 0;padding:18px;border:1px solid var(--line);border-radius:16px;position:sticky;top:5px;z-index:1}
label,output{font-weight:700}input,select{color:inherit;accent-color:var(--red);font:inherit;min-width:0;background:var(--surface)}
input[type=range]{width:100%;margin:12px 0;cursor:pointer}form{display:flex;gap:8px;flex-wrap:wrap;margin-top:12px}select,input[type=search]{flex:1 1 154px;border:1px solid var(--line);border-radius:9px;padding:9px}
article{display:grid;grid-template-columns:46px 1fr auto;align-items:start;gap:15px;border-bottom:1px solid var(--line);padding:20px 0}article[hidden]{display:none}
article b{background:var(--surface);border:1px solid var(--line);padding:9px 0;border-radius:12px;text-align:center;font-size:1.12rem}strong,.tag{color:var(--red);font-size:.85rem}article.keep strong{color:var(--green)}small{color:var(--muted)}h2{font-size:1.14rem;line-height:1.27;margin:6px 0}a{color:inherit;text-decoration:none}a:hover{text-decoration:underline}
input::placeholder{color:var(--muted);opacity:1}@media(max-width:600px){section{position:static}select,input[type=search]{flex-basis:100%}article{grid-template-columns:40px 1fr;gap:8px 12px}strong{grid-column:2}}@media(prefers-color-scheme:dark){body{background:#10141c;color:#f7f7fa;--red:#ff7686;--muted:#bdc5d2;--line:#36404e;--surface:#1c222d;--green:#6cd9a4}}
</style>
<header><b>VOZ DO PROFESSOR &nbsp; / &nbsp; ESTUDO EDITORIAL</b><h1>O que entra em Direitos e Notícias?</h1>
<p>Simulação local com ${rows.length} notícias. Ajuste a nota mínima para comparar. Nada é publicado ou excluído. As leis ficam fora da seleção.</p></header>
<section><label for="cut">Nota mínima</label> &nbsp;<output for="cut" id="value"></output> / 100
<input type="range" id="cut" min="0" max="100" value="${minimumScore}">
<div id="totals" aria-live="polite"></div>
<form onsubmit="return false"><select id="mode" aria-label="Exibição"><option value="out">Fora da seção</option><option value="in">Na seção</option><option value="all">Todas</option><option value="tag">Mudança de tag</option></select>
<input type="search" id="q" aria-label="Buscar notícia" placeholder="Buscar título, tema ou fonte"></form></section>
<main>${rows.join('\n')}</main><p id="empty" hidden>Nenhuma notícia nesta seleção.</p>
<script>
const el=id=>document.getElementById(id), all=[...document.querySelectorAll('article')];
const clean=s=>s.normalize('NFD').replace(/[\\u0300-\\u036f]/g,'').toLowerCase();
function draw(){
 const cut=Number(el('cut').value), mode=el('mode').value, term=clean(el('q').value.trim());
 let inside=0,shown=0;
 for(const a of all){
   const keep=Number(a.dataset.score)>=cut;
   inside+=Number(keep);
   a.classList.toggle('keep',keep);
   a.querySelector('strong').textContent=keep?'Na seção':'Fora da seção';
   const show=mode==='all'||(mode==='tag'?!!a.querySelector('.tag'):keep===(mode==='in'));
   a.hidden=!show||!clean(a.querySelector('div').textContent).includes(term);
   shown+=Number(!a.hidden);
 }
 el('value').textContent=cut;
 el('totals').textContent=inside+' na seção  ·  '+(all.length-inside)+' fora  ·  '+shown+' na lista abaixo';
 el('empty').hidden=shown>0;
}
document.addEventListener('input',draw);draw();
</script></html>`;
writeFileSync(output, html, { flag: 'wx' });
console.log('Notícias avaliadas', rows.length);
