import sharp from 'sharp';
sharp.concurrency(1);
sharp.cache(false);
const escape = (value) =>
  String(value || '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[c],
  );
function lines(text, max) {
  const output = [''];
  for (const word of String(text).split(/\s+/)) {
    if ((output.at(-1) + ' ' + word).trim().length > max) output.push(word);
    else output[output.length - 1] = (output.at(-1) + ' ' + word).trim();
  }
  return output.filter(Boolean);
}
export function subtitle(record) {
  const text = String(record.summary || record.excerpt || record.body || '')
    .replace(/<[^>]*>/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  const first = text.match(/^.*?[.!?](?:\s|$)/)?.[0]?.trim() || text;
  return first.length > 150 ? first.slice(0, 147).replace(/\s+\S*$/, '') + '…' : first;
}
export function postSvg(record, measured, withPhoto = false) {
  const titleEnd = 285 + measured.height;
  const summary = lines(subtitle(record), 46);
  const shown = summary.slice(
    0,
    withPhoto ? 4 : Math.min(4, Math.max(0, Math.floor((1040 - titleEnd) / 38))),
  );
  if (summary.length > shown.length && shown.length)
    shown[shown.length - 1] = shown.at(-1).replace(/\s+\S*$/, '') + '…';
  const rawDate = record.sourceDate || record.firstPublishedAt || record.updatedAt;
  const date = new Date(
    /^\d{4}-\d{2}-\d{2}$/.test(rawDate || '') ? rawDate + 'T12:00:00Z' : rawDate,
  );
  const dateText = Number.isFinite(date.getTime())
    ? date.toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' })
    : 'Consulte a fonte';
  const source = lines(record.sourceName || record.source || 'Fonte original', 48).slice(
    0,
    withPhoto ? 1 : 2,
  );
  const credit = withPhoto ? lines('Foto: ' + record.imageCredit, 65).slice(0, 2) : [];
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1350" viewBox="0 0 1080 1350"><rect width="1080" height="1350" fill="#f7f6f2"/><rect x="48" y="48" width="984" height="1254" rx="36" fill="#fff"/><rect x="96" y="108" width="64" height="64" rx="18" fill="#b82c36"/><path d="M112 126h32v22h-20l-10 8v-8h-2z" fill="none" stroke="white" stroke-width="3"/><g fill="#171c28" font-family="DejaVu Sans,Arial,sans-serif"><text x="184" y="150" font-size="34" font-weight="700">Voz do Professor</text><text x="96" y="250" font-size="25" letter-spacing="2" fill="#b82c36">${escape(record.type?.toUpperCase())}</text>${shown.map((line, i) => `<text x="96" y="${titleEnd + 50 + i * 38}" font-size="28" fill="#555e6a">${escape(line)}</text>`).join('')}<path d="M96 1090h888" stroke="#dedfe3"/><text x="96" y="1140" font-size="23" fill="#555e6a">${escape(dateText)} · Fonte original</text>${source.map((line, i) => `<text x="96" y="${1180 + i * 28}" font-size="24">${escape(line)}</text>`).join('')}${credit.map((line, i) => `<text x="96" y="${1215 + i * 24}" font-size="21" fill="#555e6a">${escape(line)}</text>`).join('')}<text x="96" y="1280" font-size="24" fill="#b82c36">@voz.professor · Informação com referência</text></g></svg>`;
}
export async function renderPost(record, destination, { photoPath } = {}) {
  if (record.image && (!photoPath || !record.imageCredit))
    throw new Error('Foto ou crédito indisponível; publicação aguarda correção.');
  const withPhoto = !!photoPath;
  let title;
  for (const size of [56, 50, 44, 38, 34]) {
    title = await sharp({
      text: {
        text: `<span foreground="#171c28">${escape(record.title)}</span>`,
        font: `DejaVu Sans Bold ${size}`,
        width: 888,
        rgba: true,
        wrap: 'word-char',
        spacing: 8,
      },
    })
      .png()
      .toBuffer({ resolveWithObject: true });
    if (title.info.height <= (withPhoto ? 350 : 650)) break;
  }
  if (title.info.height > (withPhoto ? 350 : 650))
    throw new Error('Manchete não cabe com legibilidade; revisão necessária.');
  const layers = [{ input: title.data, left: 96, top: 285 }];
  if (withPhoto) {
    const top = 285 + title.info.height + 65 + Math.min(4, lines(subtitle(record), 46).length) * 38,
      height = Math.min(420, 1050 - top);
    const photo = await sharp(photoPath, { limitInputPixels: 16000000 })
      .rotate()
      .resize({ width: 888, height, fit: 'contain', background: '#f0f2f5' })
      .jpeg({ quality: 88 })
      .toBuffer();
    layers.push({ input: photo, left: 96, top });
  }
  return sharp(Buffer.from(postSvg(record, title.info, withPhoto)), {
    limitInputPixels: 1080 * 1350,
  })
    .composite(layers)
    .jpeg({ quality: 86, mozjpeg: true })
    .toFile(destination);
}
