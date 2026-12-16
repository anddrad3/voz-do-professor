import sharp from 'sharp';
import { z } from 'zod';
export const photo = z.string().min(80).max(5000000);
export const scans = z.array(photo).min(1).max(25);
const invalid = () =>
  Object.assign(
    Error('Imagem inválida ou arquivo acima do limite. Use uma versão menor ou um link HTTPS.'),
    { status: 400 },
  );
async function recode(value, portrait) {
  const raw = Buffer.from(value, 'base64');
  if (raw.length > 3600000 || raw[0] !== 255 || raw[1] !== 216 || raw[2] !== 255) throw invalid();
  try {
    const image = sharp(raw, { limitInputPixels: 3600000, failOn: 'warning' });
    if ((await image.metadata()).format !== 'jpeg') throw invalid();
    const { data, info } = await image
      .rotate()
      .resize(
        portrait
          ? { width: 360, height: 360, fit: 'cover' }
          : { width: 1470, height: 1470, fit: 'inside', withoutEnlargement: true },
      )
      .jpeg({ quality: 82 })
      .toBuffer({ resolveWithObject: true });
    if (info.width < 48 || info.height < 48) throw invalid();
    return { data, width: info.width, height: info.height };
  } catch {
    throw invalid();
  }
}
let active = 0;
export async function prepareMedia(d) {
  const { portrait, pages } = d;
  if (!portrait && !pages) return null;
  if (active >= 2)
    throw Object.assign(Error('Processamento ocupado. Tente novamente.'), { status: 429 });
  active++;
  try {
    if (portrait) return { type: 'jpeg', body: (await recode(portrait, true)).data };
    const { jsPDF } = await import('jspdf');
    let doc,
      size = 0;
    for (const page of pages) {
      const { data, width, height } = await recode(page, false);
      if ((size += data.length) > 2400000) throw invalid();
      const format = [width * 0.5, height * 0.5],
        orientation = width > height ? 'l' : 'p';
      if (!doc) doc = new jsPDF({ unit: 'pt', format, orientation, compress: true });
      else doc.addPage(format, orientation);
      doc.addImage(new Uint8Array(data), 'JPEG', 0, 0, ...format);
    }
    return { type: 'pdf', body: Buffer.from(doc.output('arraybuffer')) };
  } finally {
    active--;
  }
}
export function sendMedia(db, key, res, review = false) {
  const media = db
    .prepare(
      "SELECT m.type,m.body FROM academic_media m JOIN academic_entries a ON a.id=m.entry_id WHERE a.id=? AND (a.status='approved' OR (? AND a.status='pending'))",
    )
    .get(key, Number(review));
  if (!media) return res.sendStatus(404);
  res
    .set({
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': "default-src 'none'; frame-ancestors 'none'",
      'Content-Disposition':
        media.type === 'pdf' ? 'attachment; filename="trabalho.pdf"' : 'inline',
    })
    .type(media.type === 'pdf' ? 'application/pdf' : 'image/jpeg')
    .send(Buffer.from(media.body));
}
