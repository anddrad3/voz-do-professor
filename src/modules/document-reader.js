import { excerpts } from '../../shared/excerpts.js';
export const reader = (area) =>
  ['research', 'contests'].includes(area)
    ? `<details class="agent-location" data-reader><summary>${area === 'contests' ? 'Ler edital e comparar formação' : 'Ler documento ou transcrever imagem'}</summary>
<p>Abra um PDF de texto ou uma foto de texto impresso em português. A leitura é local. Revise falhas de OCR e remova dados pessoais antes de compartilhar. Manuscritos podem exigir transcrição manual.</p>
<label>Documento autorizado<input type="file" accept=".pdf,image/png,image/jpeg" data-doc></label>
${area === 'contests' ? '<label>Formação para comparar (opcional)<input maxlength="140" data-degree placeholder="Licenciatura em História"></label>' : ''}
<p role="status" data-read-status></p>
<button type="button" class="button small" data-rank>Selecionar trechos para a pergunta</button>
<label>Trechos para revisar<textarea rows="6" data-excerpt maxlength="2300"></textarea></label>
<label class="check"><input type="checkbox" data-use>Incluir apenas os trechos revisados e a formação nesta pergunta ao Google</label></details>`
    : '';
export function mountReader(root) {
  const box = root.querySelector('[data-reader]');
  if (!box) return;
  let pages = [],
    seq = 0;
  const get = (s) => box.querySelector(s),
    out = get('[data-excerpt]'),
    status = get('[data-read-status]');
  const rank = () => {
    out.value = excerpts(pages, root.querySelector('[name=message]').value);
    get('[data-use]').checked = false;
  };
  get('[data-rank]').onclick = rank;
  get('[data-doc]').onchange = async (e) => {
    const file = e.target.files[0],
      version = ++seq;
    pages = [];
    rank();
    status.textContent = '';
    if (!file) return;
    status.textContent = 'Lendo neste dispositivo…';
    try {
      const pdf = file.name.toLowerCase().endsWith('.pdf');
      const next = pdf
        ? (await (await import('./local-doc.js')).readPdf(file)).pages
        : await (await import('./local-ocr.js')).readPrint(file);
      if (version !== seq) return;
      pages = next;
      rank();
      status.textContent = out.value
        ? pdf
          ? pages.length + ' página(s) lida(s). Revise os trechos.'
          : 'Transcrição automática incerta. Confira com o original.'
        : 'Nenhum texto encontrado. Tente uma foto nítida da página.';
    } catch {
      status.textContent =
        'Não foi possível ler. Use um PDF sem senha até 12 MB ou uma imagem até 6 MB.';
    }
  };
  root.querySelector('[data-agent-clear]').addEventListener('click', () => {
    seq++;
    pages = [];
    get('[data-doc]').value = '';
    status.textContent = '';
    if (get('[data-degree]')) get('[data-degree]').value = '';
    rank();
  });
}
export function userExcerpt(form) {
  if (!form.querySelector('[data-use]')?.checked) return {};
  const passage = form.querySelector('[data-excerpt]').value.trim(),
    degree = form.querySelector('[data-degree]')?.value.trim();
  if (!passage && !degree) throw Error('Selecione um trecho ou informe sua formação.');
  return {
    document: [degree ? 'Formação declarada: ' + degree : '', passage].filter(Boolean).join('\n'),
  };
}
