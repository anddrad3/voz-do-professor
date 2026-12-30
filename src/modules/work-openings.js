import { enabled, loadRecords, state } from '../api.js';
import { detailUrl, fmtDate, money, h } from '../ui.js';

export async function openings() {
  if (!enabled('opportunity') && !enabled('contests')) return '';
  const {city, state:uf} = state.filters.school || {};
  const region = [city,uf].filter(Boolean).join(' · ');
  const records = await Promise.allSettled(['contests','opportunity'].map(kind =>
    loadRecords(kind,{city,state:uf})));
  const unique = new Map(records.flatMap(r=>r.value || []).map(r=>[r.id,r]));
  const cards = [...unique.values()].sort((a,b)=> Number(a.situation==='Encerrado')-Number(b.situation==='Encerrado'))
    .map(r=>`<article class="opening">
      <small>${h([r.type,r.city,r.state].filter(Boolean).join(' · '))}</small>
      <h3><a href="${detailUrl(r)}">${h(r.title)}</a></h3>
      <div>${h(r.situation || 'Verifique o edital')} · Prazo: ${r.closes ? fmtDate(r.closes) : 'não informado'}</div>
      <div>Salário: ${money(r.salary)} · Disciplina: ${h(r.discipline || 'não informada')}</div>
    </article>`);
  const failed = records.some(r=>r.status==='rejected');
  const error = failed ? '<p>Não foi possível carregar todas as vagas. <button class="button" data-action="retry">Tentar de novo</button></p>' : '';
  return `<section class="openings"><h2>Concursos e vagas${region?' · '+h(region):''}</h2>${error}
    ${cards.slice(0,3).join('') || (failed?'':'<p>Nenhuma oportunidade cadastrada nesta região. Tente ampliar a busca.</p>')}
    ${cards.length>3?`<details><summary>Mais ${cards.length-3} oportunidades</summary>${cards.slice(3).join('')}</details>`:''}
    </section>`;
}
