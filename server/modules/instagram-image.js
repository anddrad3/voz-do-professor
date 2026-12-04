import sharp from 'sharp';
import { readFile } from 'node:fs/promises';
sharp.concurrency(1);
sharp.cache(false);
const escape = (value) =>
  String(value || '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[c],
  );
export function subtitle(record) {
  const text = String(record.summary || record.excerpt || record.body || '')
    .replace(/<[^>]*>/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  const sentences = [...new Intl.Segmenter('pt-BR', { granularity: 'sentence' }).segment(text)]
    .map((part) => part.segment.trim())
    .filter((sentence) => /[.!?]$/.test(sentence) && !/(?:…|\.\.\.)$/.test(sentence));
  return (
    sentences.map((s) => s.trim()).find((s) => s.length <= 240 && s.length > 15) ||
    (text.length <= 240 && text && !/[.…]$/.test(text)
      ? text + '.'
      : 'Confira os detalhes e a referência na fonte original.')
  );
}
async function textLayer(
  text,
  {
    width = 888,
    height,
    color = '#202321',
    bold = false,
    align = 'left',
    sizes = [64, 58, 52, 46, 40, 36, 32],
  },
) {
  for (const size of sizes) {
    const out = await sharp({
      text: {
        text: `<span foreground="${color}">${escape(text)}</span>`,
        font: `DejaVu Sans${bold ? ' Bold' : ''} ${size}`,
        width,
        align,
        rgba: true,
        wrap: 'word-char',
        spacing: 5,
      },
    })
      .png()
      .toBuffer({ resolveWithObject: true });
    if (out.info.height <= height) return out;
  }
  throw new Error('Texto não cabe com legibilidade; revisão necessária.');
}
export function postSvg(record, measured, withPhoto = false) {
  const dark = withPhoto && record.instagramTemplate === 'photo-overlay';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1350"><defs><linearGradient id="shade" x2="0" y2="1"><stop stop-color="#071417" stop-opacity=".25"/><stop offset=".45" stop-color="#071417" stop-opacity=".3"/><stop offset="1" stop-color="#071417" stop-opacity=".98"/></linearGradient></defs>${dark ? '<rect width="1080" height="1350" fill="url(#shade)"/>' : '<rect width="1080" height="1350" fill="#eeede7"/><rect x="0" y="85" width="155" height="58" rx="15" fill="#343b39"/><rect x="945" y="600" width="135" height="60" rx="15" fill="#b82c36"/><rect x="-30" y="670" width="105" height="45" rx="12" fill="#c6c7c2"/><rect x="1010" y="880" width="100" height="65" rx="14" fill="#343b39"/>'}<g font-family="DejaVu Sans,Arial,sans-serif" fill="${dark ? '#fff' : '#202321'}"><text x="178" y="99" font-size="30" font-weight="bold">Voz do Professor</text><text x="178" y="135" font-size="22">@voz.professor · ${escape(record.type || 'Educação')}</text><text x="96" y="1235" font-size="22">${escape((record.sourceName || record.source || 'Fonte original').slice(0, 65))}</text><text x="96" y="1270" font-size="18">${escape(withPhoto ? (record.image ? 'Foto: ' + String(record.imageCredit).slice(0, 85) : 'Imagem ilustrativa · Wikimedia Commons · CC0') : 'Informação com referência · Leia a legenda')}</text><text x="96" y="1300" font-size="18">Fonte e créditos completos na legenda · ${escape(record.sourceDate || '')}</text></g><desc>${escape(subtitle(record))}</desc></svg>`;
}
export async function renderPost(record, destination, { photoPath } = {}) {
  if (record.image && (!photoPath || !record.imageCredit))
    throw new Error('Foto ou crédito indisponível; publicação aguarda correção.');
  const photo = !!photoPath,
    overlay = photo && record.instagramTemplate === 'photo-overlay',
    color = overlay ? '#ffffff' : '#202321';
  const title = await textLayer(record.title, {
    height: photo ? 340 : 600,
    color,
    bold: true,
    align: photo ? 'left' : 'center',
  });
  const summary = await textLayer(subtitle(record), {
    height: 160,
    color: overlay ? '#eeeeee' : '#505955',
    align: photo ? 'left' : 'center',
    sizes: [29, 27, 25, 23],
  });
  const layers = [];
  if (photo && overlay)
    layers.push({
      input: await sharp(photoPath, { limitInputPixels: 16000000 })
        .rotate()
        .resize(1080, 1350, { fit: 'cover' })
        .toBuffer(),
      left: 0,
      top: 0,
    });
  layers.push({ input: Buffer.from(postSvg(record, title.info, photo)), left: 0, top: 0 });
  if (photo && !overlay)
    layers.push({
      input: await sharp(photoPath, { limitInputPixels: 16000000 })
        .rotate()
        .resize(936, 440, { fit: 'cover' })
        .toBuffer(),
      left: 72,
      top: 184,
    });
  let logo;
  for (const path of ['dist/instagram-profile.svg', 'public/instagram-profile.svg']) {
    try {
      logo = await readFile(path);
      break;
    } catch {
      /* source or built runtime */
    }
  }
  if (logo)
    layers.push({
      input: await sharp(logo).resize(80, 80, { fit: 'contain' }).png().toBuffer(),
      left: 78,
      top: 65,
    });
  const total = title.info.height + 36 + summary.info.height;
  const top = photo ? (overlay ? 1180 - total : 690) : Math.round((1350 - total) / 2);
  layers.push(
    { input: title.data, left: 96, top },
    { input: summary.data, left: 96, top: top + title.info.height + 36 },
  );
  return sharp({ create: { width: 1080, height: 1350, channels: 3, background: '#eeede7' } })
    .composite(layers)
    .jpeg({ quality: 87, mozjpeg: true })
    .toFile(destination);
}
