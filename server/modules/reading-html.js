import { catalogPage } from './catalog.js';
import { settings } from './settings.js';
import { unpack } from '../db.js';
const h = (value) =>
  String(value ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
const link = (url) => {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' && !parsed.username && !parsed.password
      ? h(parsed.href)
      : '';
  } catch {
    return '';
  }
};
export function readingHtml(db, { id, page = 1, base = '/voz-do-professor' } = {}) {
  if (!id && !settings(db).features.content)
    return {
      html: '<article class="card"><h1>Conteúdo indisponível</h1><p>Esta ferramenta está desativada.</p></article>',
    };
  let catalog;
  let rows,
    pages = 1;
  if (id) {
    if (!/^[a-zA-Z0-9_-]{1,100}$/.test(id)) return null;
    const row = db
      .prepare(
        "SELECT * FROM records WHERE id=? AND kind IN ('content','story') AND status='published' AND demo=0",
      )
      .get(id);
    if (!row || !settings(db).features[row.kind==='story'?'voice':'content'] || JSON.parse(row.data).type==='Piso salarial') return null;
    rows = [unpack(row)];
  } else {
    const result = catalogPage(db, { page: Math.max(1, Math.min(100000, Number(page) || 1)) });
    catalog = result;
    rows = result.items;
    pages = result.pages;
    page = result.page;
  }
  const articles = rows
    .map(
      (r) =>
        `<article class="card"><p class="meta">${h(r.type)} · ${h(r.sourceName)}</p><h${id ? '1' : '2'}>${id ? h(r.title) : `<a href="${h(base)}/leitura/${encodeURIComponent(r.id)}">${h(r.title)}</a>`}</h${id ? '1' : '2'}>${/^[a-f0-9]{40}\.jpg$/.test(r.image || '') && r.imageCredit ? `<figure class="record-image"><img src="${h(base)}/media/${r.image}" alt="" width="800" height="500" loading="lazy"><figcaption>${h(r.imageCredit)}</figcaption></figure>` : ''}<p class="body">${h(id ? r.body || r.summary : r.summary || r.body)}</p><p>${h([r.city, r.state, r.country === 'BR' ? 'Brasil' : r.country].filter(Boolean).join(' · '))}</p>${link(r.sourceUrl) ? `<a class="button" href="${link(r.sourceUrl)}" rel="noopener noreferrer" target="_blank">Conferir fonte original</a>` : ''}</article>`,
    )
    .join('');
  return {
    id,
    meta: id ? previewMeta(rows[0]) : '',
    catalog,
    html: `<section class="reading-server"><nav><a class="button small" href="${h(base)}/">Direitos e Notícias</a>${settings(db).features.voice ? ` <a class="button small" href="${h(base)}/formularios/voz-do-professor.pdf">Formulário de relato</a>` : ''}</nav>${id ? '' : '<h1>Direitos e Notícias</h1><p>Voz do Professor · Informação, autonomia e valorização docente.</p>'}<noscript><p>Modo de leitura sem JavaScript. Notícias, fontes e formulário continuam disponíveis; filtros interativos e consultas exigem JavaScript.</p></noscript><div class="${id ? 'publication-thread' : 'grid'}">${articles || '<p>Nenhuma publicação disponível.</p>'}</div>${!id ? `<nav class="form-actions" aria-label="Páginas do catálogo">${page > 1 ? `<a class="button" href="${h(base)}/leitura?page=${page - 1}">Anterior</a>` : ''}<span>Página ${page} de ${Math.max(1, pages)}</span>${page < pages ? `<a class="button" href="${h(base)}/leitura?page=${page + 1}">Próxima</a>` : ''}</nav>` : ''}</section>`,
  };
}

function previewMeta(r) {
  const base='https://vozdoprofessor.com.br/';
  const image=/^[a-f0-9]{40}\.jpg$/.test(r.image || '') && r.imageCredit ? 'media/'+r.image : 'logo.png';
  const description=(r.summary||r.excerpt||r.body||r.title).replace(/\s+/g,' ').slice(0,220);
  return Object.entries({type:'article',title:r.title,description,image:base+image,url:base+'leitura/'+r.id,site_name:'Voz do Professor'})
    .map(([key,value])=>`<meta property="og:${key}" content="${h(value)}">`).join('');
}
