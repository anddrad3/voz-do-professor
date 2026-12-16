import { memberRequest } from './member-client.js';
import { h } from '../ui.js';
export function attachment(id, d, admin = false) {
  if (!['jpeg', 'pdf'].includes(d.media)) return '';
  const url =
    import.meta.env.BASE_URL +
    'api/' +
    (admin ? 'admin/' : '') +
    'academic/' +
    encodeURIComponent(id) +
    '/media';
  return d.media === 'jpeg'
    ? '<img class="academic-photo" width="108" height="108" alt="Foto de perfil" src="' + url + '">'
    : '<a class="button small" download="trabalho.pdf" href="' +
        url +
        '">Baixar PDF de leitura</a>';
}
export function uploadControl(person) {
  return person
    ? `<label class="field">Foto pública opcional<input type="file" accept="image/jpeg,image/png" data-photo></label><label class="check" hidden data-preserve><input type="checkbox" data-keep checked>Manter a foto atual</label>`
    : `<label class="field">PDF autorizado (até 25 páginas)<input type="file" accept="application/pdf" data-paper></label>
 <small>A cópia de leitura reproduz páginas como imagens. Não preserva assinaturas digitais, links ou texto selecionável. Para acessibilidade, inclua o link do original quando possível.</small>
 <button type="button" class="button small" data-match>Conferir referências no catálogo</button><div data-matches role="status"></div>`;
}
export function bindFiles(form) {
  const button = form.querySelector('[data-match]');
  if (!button) return;
  button.onclick = async () => {
    const dest = form.querySelector('[data-matches]');
    button.disabled = true;
    dest.textContent = 'Procurando títulos e DOI…';
    try {
      const file = form.querySelector('[data-paper]').files[0];
      const pages = file ? (await (await import('./local-doc.js')).readPdf(file)).pages : [];
      const extract = pages.slice(-6).join(' ').slice(-10000);
      if (
        extract &&
        !confirm(
          'Pesquisar referências usando até 10 mil caracteres do fim do PDF neste portal? Confirme apenas para material autorizado e sem dados privados.',
        )
      ) {
        dest.textContent = 'Consulta cancelada.';
        return;
      }
      const found = await memberRequest('/academic/references', 'POST', {
        text: (form.elements.references.value + ' ' + extract).slice(0, 15000),
      });
      dest.innerHTML = found.length
        ? '<p>Possíveis referências. Marque somente as que conferiu no original e informe a bibliografia.</p>' +
          found
            .map(
              (r) =>
                '<label class="check"><input type="checkbox" data-cite value="' +
                h(r.id) +
                '">' +
                h(r.title) +
                '</label>',
            )
            .join('')
        : 'Nenhuma correspondência. Você pode informar o código manualmente.';
    } catch {
      dest.textContent =
        'Não foi possível comparar as referências. Confira o arquivo ou use os códigos.';
    } finally {
      button.disabled = false;
    }
  };
}
export async function readFile(form, data) {
  const photo = form.querySelector('[data-photo]')?.files[0],
    pdf = form.querySelector('[data-paper]')?.files[0];
  if (photo) {
    if (photo.size > 5000000 || !['image/png', 'image/jpeg'].includes(photo.type))
      throw Error('Use PNG ou JPEG de até 5 MB.');
    const img = await createImageBitmap(photo),
      canvas = document.createElement('canvas'),
      side = Math.min(img.width, img.height);
    canvas.width = canvas.height = 360;
    canvas
      .getContext('2d')
      .drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, 360, 360);
    img.close();
    data.portrait = canvas.toDataURL('image/jpeg', 0.89).split(',')[1];
  } else if (form.querySelector('[data-preserve]:not([hidden]) [data-keep]:checked'))
    data.keepPhoto = true;
  if (pdf)
    data.pages = (await (await import('./local-doc.js')).readPdf(pdf, { images: true })).scans;
  if (data.cites) {
    if (!data.pages && !data.url) throw Error('Anexe o PDF ou informe o link autorizado.');
    data.cites = [
      ...new Set([
        ...data.cites,
        ...Array.from(form.querySelectorAll('[data-cite]:checked'), (el) => el.value),
      ]),
    ];
    if (data.cites.length && !data.references)
      throw Error('Inclua as referências que conferiu no original.');
  }
}
