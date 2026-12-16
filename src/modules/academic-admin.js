import { attachment } from './academic-files.js';
import { sheet } from './academic.js';
import { h, toast } from '../ui.js';
import { statusLabel } from '../../shared/academic.js';
let status = 'pending',
  page = 1;
export async function reviewPage(request) {
  const rows = await request('/academic?status=' + status + '&page=' + page);
  return `<section data-acad-admin class="academic" data-cs="skip"><h1>Moderação acadêmica</h1><p>Confira autoria, origem e autorização. Abra apenas endereços de instituições confiáveis. Confirme cada referência declarada no documento original antes de aprovar.</p>
 <div class="form-actions">${Object.entries(statusLabel)
   .map(
     ([v, l]) =>
       `<button class="button small" data-status="${v}" ${status === v ? 'disabled' : ''}>${h(l)}</button>`,
   )
   .join('')}</div>
 ${
   rows
     .slice(0, 10)
     .map(
       ({
         id,
         data,
         note,
       }) => `<article class="card" data-id="${id}">${attachment(id, data, true)}${sheet(data)}<p>${h(data.url)}</p><p>${h(note)}</p>
 ${(data.cites || []).map((k) => `<a class="button small" href="./#/academia/${encodeURIComponent(k)}" target="_blank" rel="noopener">Conferir ficha ${h(k)}</a>`).join('')}
 ${status === 'pending' ? '<label class="check"><input type="checkbox"> Conferi autoria, destino, licença e citações no original. A aprovação é editorial.</label><div class="form-actions"><button class="button primary" data-review="approved">Aprovar e publicar</button><button class="button" data-review="rejected">Recusar</button></div>' : status === 'approved' ? '<button class="button" data-review="withdrawn">Retirar do catálogo</button>' : ''}</article>`,
     )
     .join('') || '<p>Nenhum registro nesta etapa.</p>'
 }
 <div class="form-actions"><button class="button" data-move="-1" ${page === 1 ? 'disabled' : ''}>Anterior</button>Página ${page}<button class="button" data-move="1" ${rows.length <= 10 ? 'disabled' : ''}>Próxima</button></div></section>`;
}
export function mountReview(request, render) {
  const root = document.querySelector('[data-acad-admin]');
  if (!root) return;
  root.onclick = async (e) => {
    const b = e.target.closest('button');
    if (!b || b.disabled) return;
    b.disabled = true;
    try {
      if (b.dataset.status) {
        status = b.dataset.status;
        page = 1;
      }
      if (b.dataset.move) page += Number(b.dataset.move);
      if (b.dataset.review) {
        const article = b.closest('article'),
          decision = b.dataset.review,
          verified = !!article.querySelector('input')?.checked;
        if (decision === 'approved' && !verified) throw Error('Confirme a revisão.');
        const note =
          decision === 'approved'
            ? ''
            : prompt('Motivo opcional para o autor. Confirme a decisão.');
        if (note === null || (decision === 'approved' && !confirm('Publicar esta ficha?'))) return;
        await request('/academic/' + article.dataset.id + '/review', { decision, note, verified });
      }
      await render({ scrollTarget: '[data-acad-admin]' });
    } catch (e) {
      toast(e.message);
    } finally {
      b.disabled = false;
    }
  };
}
