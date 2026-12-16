import { api, enabled } from '../api.js';
import { h, field, select, check, textarea, external, heading, empty, toast } from '../ui.js';
import { kinds, origins, categories, statusLabel } from '../../shared/academic.js';
import { collections } from '../../shared/acervos.js';
import { memberRequest } from './member-client.js';
import './academic.css';
import { attachment, uploadControl, bindFiles, readFile } from './academic-files.js';
const profile = kinds[0];
const options = () => kinds.filter((k) => k !== 'Fonte histórica' || enabled('archive'));
const path = (id) => '#/academia/' + encodeURIComponent(id);
let search = { q: '', kind: '', page: 1 };
const card = (d) =>
  `<article class="card"><div class="meta">${h(d.kind)} · ${h(d.area)}</div><h2><a href="${path(d.id)}">${h(d.title)}</a></h2><strong>${h(d.authors.join(' · '))}</strong><p>${h(d.summary)}</p><p class="muted">${h(d.keywords.join(' · '))}</p><a class="button small" href="${path(d.id)}">Abrir ficha</a></article>`;
const list = (items) => `<div class="academic-cards">${items.map(card).join('')}</div>`;
const detailFields = {
  education: 'Formação',
  institution: 'Instituição ou acervo',
  origin: 'Origem declarada',
  license: 'Licenciamento',
  orcid: 'ORCID',
  doi: 'DOI',
  date: 'Data da obra',
  period: 'Período histórico',
  place: 'Local de origem',
  references: 'Referências bibliográficas',
};
export const sheet = (d) =>
  `<p class="meta">${h(d.kind)} · ${h(d.area)}</p><h2>${h(d.title)}</h2><strong>${h((d.authors || []).join(' · '))}</strong><p class="academic-text">${h(d.summary)}</p><p>${h(d.keywords.join(' · '))}</p><dl>${Object.entries(
    detailFields,
  )
    .map(([k, v]) => (d[k] ? `<dt>${v}</dt><dd class="academic-text">${h(d[k])}</dd>` : ''))
    .join(
      '',
    )}</dl>${d.url ? external(d.url, 'Abrir fonte original') : ''} ${d.orcid ? external('https://orcid.org/' + d.orcid, 'ORCID') : ''}`;
export async function academicPage(id) {
  if (id) {
    const d = await api('/academic/' + encodeURIComponent(id));
    return `<section class="academic"><a class="button small" href="#/academia">Voltar à pesquisa</a><article class="card"><h1>Ficha acadêmica</h1>${attachment(d.id, d)}${sheet(d)}<p class="muted">Entrada revisada em ${h(new Date(d.updatedAt).toLocaleDateString('pt-BR'))}. A moderação do portal não equivale a revisão científica.</p><p>Código para citar no mapa <code>${h(d.id)}</code></p><div class="form-actions">${enabled('knowledge') ? `<a class="button primary" href="#/mapa/${d.id}">Explorar conexões</a>` : ''}</div></article>${d.linked.length ? '<h2>Perfil e produções vinculadas</h2>' + list(d.linked) : ''}</section>`;
  }
  const { items, more } = await api('/academic?' + new URLSearchParams(search));
  return (
    heading(
      'Pesquisa e memória',
      'Hub acadêmico',
      'Encontre pesquisadores, trabalhos e fontes primárias. Cada ficha leva à origem do material.',
    ) +
    `<section class="academic" data-cs="skip">
 <div class="form-actions"><a class="button primary" href="#/perfil">Enviar produção ou perfil</a>${enabled('knowledge') ? '<a class="button" href="#/mapa">Mapa do conhecimento</a>' : ''}</div>
 <form data-acad-search class="card form-grid">${field('q', 'Título, autoria ou tema', search.q, 'search', 'maxlength="240"')}${select('kind', 'Tipo de registro', options(), search.kind)}<button class="button">Pesquisar</button></form>
 <details class="card"><summary>Ampliar a pesquisa em bibliotecas e no OpenAlex</summary>
 <form data-discover class="stack"><label>Tema ou autoria<input name="term" minlength="3" maxlength="100" required placeholder="Ex. História da escola pública"></label>
 <small>O tema pesquisado será enviado à fonte escolhida. Use apenas termos públicos. Resultados externos não passam por moderação do portal.</small>
 <div class="form-actions"><button class="button primary">Consultar OpenAlex</button>
 <button class="button" value="usp" name="library">Buscar na Brasiliana USP ↗</button></div><div data-discovered aria-live="polite"></div></form></details>
 ${enabled('archive') ? `<details class="card"><summary>Acervo histórico · bibliotecas e arquivos</summary><p>Consulte a instituição para saber se a reprodução é autorizada. A disponibilidade depende de cada acervo.</p>${collections.map(([name, info, url]) => `<div class="academic-line">${external(url, name)}<span>${h(info)}</span></div>`).join('')}<button type="button" class="button" data-acad-archive>Ver fontes históricas indexadas</button></details>` : ''}
 <p class="muted">O portal modera metadados e links. A declaração sobre revisão por pares é do autor. Consulte o periódico ou repositório para confirmar.</p>
 ${items.length ? list(items) : empty('Nenhum registro para este recorte', 'Experimente outro tema ou remova o filtro.')}
 <div class="form-actions"><button class="button" data-acad-page="-1" ${search.page === 1 ? 'disabled' : ''}>Anterior</button>Página ${search.page}<button class="button" data-acad-page="1" ${more ? '' : 'disabled'}>Próxima</button></div></section>`
  );
}
export function mountAcademic(root, render) {
  root.querySelector('[data-discover]')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const box = e.target.querySelector('[data-discovered]'),
      q = e.target.elements.term.value.trim();
    if (e.submitter?.value === 'usp') {
      window.open(
        'https://digital.bbm.usp.br/simple-search?query=' + encodeURIComponent(q),
        '_blank',
        'noopener,noreferrer',
      );
      return;
    }
    box.textContent = 'Consultando OpenAlex…';
    try {
      const items = await api('/academic/discovery?' + new URLSearchParams({ q }));
      box.innerHTML =
        items
          .map(
            (d) =>
              `<article class="academic-line"><div>${external(d.url, d.title)}<p>${h(d.authors.join(' · '))} · ${h(d.year || 'Data indisponível')}</p></div></article>`,
          )
          .join('') || 'Nenhum resultado externo.';
    } catch {
      box.textContent =
        'Pesquisa externa indisponível. Use de 3 a 100 letras e números ou tente novamente mais tarde.';
    }
  });
  root.querySelector('[data-acad-search]')?.addEventListener('submit', (e) => {
    e.preventDefault();
    search = { ...Object.fromEntries(new FormData(e.target)), page: 1 };
    void render();
  });
  root.querySelector('[data-acad-archive]')?.addEventListener('click', () => {
    search = { q: '', kind: 'Fonte histórica', page: 1 };
    void render();
  });
  for (const button of root.querySelectorAll('[data-acad-page]'))
    button.onclick = () => {
      search.page += Number(button.dataset.acadPage);
      void render({ resetScroll: true });
    };
  for (const form of root.querySelectorAll('[data-academic-submit]')) {
    bindFiles(form);
    const edit = form.querySelector('[data-edit-profile]');
    if (edit)
      edit.onclick = async () => {
        try {
          const entry = await api('/academic/' + edit.dataset.editProfile);
          for (const field of [
            'title',
            'education',
            'institution',
            'orcid',
            'url',
            'summary',
            'keywords',
            'area',
          ]) {
            const input = form.elements[field];
            if (input)
              input.value = Array.isArray(entry[field])
                ? entry[field].join('; ')
                : entry[field] || '';
          }
          form.querySelector('[data-preserve]').hidden = !entry.media;
          form.elements.title.focus();
        } catch {
          toast('Não foi possível recuperar o perfil.');
        }
      };
    form.onsubmit = async (e) => {
      e.preventDefault();
      const data = Object.fromEntries(new FormData(form));
      if (!data.consent) return toast('Autorize a publicação para enviar.');
      data.consent = true;
      data.keywords = split(data.keywords);
      if (data.kind !== profile) {
        data.authors = split(data.authors);
        data.cites = split(data.cites);
        data.showProfile = !!data.showProfile;
      }
      const b = form.querySelector('button.primary');
      b.disabled = true;
      try {
        await readFile(form, data);
        await memberRequest('/academic', 'POST', data);
        form.reset();
        await render();
        toast('Envio recebido para moderação.');
      } catch (e) {
        toast(e.message);
      } finally {
        b.disabled = false;
      }
    };
  }
  for (const b of root.querySelectorAll('[data-acad-withdraw]'))
    b.onclick = async () => {
      if (!confirm('Retirar este registro?')) return;
      try {
        await memberRequest('/academic/' + b.dataset.acadWithdraw + '/withdraw', 'POST', {});
        await render();
      } catch (e) {
        toast(e.message);
      }
    };
}
const split = (s) =>
  String(s || '')
    .split(';')
    .map((x) => x.trim())
    .filter(Boolean);
const required = (name, label) => field(name, label, '', 'text', 'required maxlength="240"');
function form(person, existing) {
  const label = person
    ? existing
      ? 'Editar perfil acadêmico'
      : 'Criar perfil acadêmico'
    : 'Compartilhar uma produção';
  return `<details><summary>${label}</summary><form class="stack" data-academic-submit>
 ${existing ? `<button type="button" class="button small" data-edit-profile="${h(existing.id)}">Carregar perfil atual</button><small>A versão pública permanece até a aprovação da nova ficha.</small>` : ''}
 ${person ? '<input type="hidden" name="kind" value="Perfil acadêmico">' : select('kind', 'Tipo', options().slice(1), '', false)}
 ${required('title', person ? 'Nome público' : 'Título')}${person ? field('education', 'Formação') + field('orcid', 'ORCID (opcional)') : required('authors', 'Autores separados por ponto e vírgula')}
 ${field('institution', 'Instituição ou acervo')}${select('area', 'Área de conhecimento', categories, '', false)}
 ${textarea('summary', person ? 'Biografia, interesses e contribuições' : 'Resumo ou descrição da fonte', '', 'required minlength="20" maxlength="3500"')}
 ${required('keywords', 'Palavras-chave separadas por ponto e vírgula')}
 ${field('url', person ? 'Página institucional (opcional)' : 'Link autorizado para o original', '', 'url', 'maxlength="1600" placeholder="https://"')}
 ${person ? '' : select('origin', 'Tipo de publicação', origins, '', false) + field('doi', 'DOI (opcional)') + field('date', 'Data de publicação', '', 'date') + field('period', 'Período histórico') + field('place', 'Local de origem') + required('license', 'Licença ou condições de uso') + textarea('references', 'Referências bibliográficas', '', 'maxlength="4500"') + field('cites', 'Códigos das fichas citadas, separados por ponto e vírgula') + check('showProfile', 'Vincular ao meu perfil acadêmico público, inclusive se criado depois')}
 ${uploadControl(person)}
 ${check('consent', 'Tenho autorização para divulgar estes dados, arquivos e links. Concordo em torná-los públicos após moderação.')}<button class="button primary">Enviar para revisão</button></form></details>`;
}
export async function myAcademic() {
  const rows = await memberRequest('/academic');
  return `<article class="card academic"><h2>Produção acadêmica</h2><p>Estes campos são destinados à publicação. A equipe lê os dados para moderação. Não inclua dados privados. Anexe uma cópia de leitura ou informe o link HTTPS de um repositório autorizado.</p>${form(
    true,
    rows.find((r) => r.kind === profile && r.status === 'approved'),
  )}${form(false)}${rows.map((r) => `<div class="academic-line"><span>${h(r.title)} · ${h(statusLabel[r.status])} ${h(r.note)}</span>${r.status === 'approved' ? `<a href="${path(r.id)}">Ficha</a>` : ''}${['pending', 'approved'].includes(r.status) ? `<button class="button small" data-acad-withdraw="${r.id}">Retirar</button>` : ''}</div>`).join('')}</article>`;
}
