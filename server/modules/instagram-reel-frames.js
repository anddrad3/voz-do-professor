import sharp from 'sharp';
import { join } from 'node:path';
import { textLayer } from './instagram-image.js';
import { reelScenes } from './instagram-reel.js';
export async function composeReelFrames(record, temp, photoPaths) {
  const scenes = reelScenes(record),
    frames = [];
  for (const [i, scene] of scenes.entries()) {
    const bg = await sharp(photoPaths[i], { limitInputPixels: 16000000 })
      .rotate()
      .resize(720, 1280, { fit: 'cover' })
      .toBuffer();
    const shade = Buffer.from(
      '<svg xmlns="http://www.w3.org/2000/svg" width="720" height="1280"><defs><linearGradient id="g" x2="0" y2="1"><stop stop-color="#11151d" stop-opacity=".4"/><stop offset=".35" stop-color="#11151d" stop-opacity=".1"/><stop offset="1" stop-color="#11151d" stop-opacity=".96"/></linearGradient></defs><rect width="720" height="1280" fill="url(#g)"/><rect x="48" y="164" width="54" height="5" rx="2" fill="#ef8295"/></svg>',
    );
    const title = await textLayer(scene.text, {
      width: 600,
      height: 440,
      color: '#ffffff',
      bold: true,
      sizes: [43, 40, 37, 34, 31, 28],
    });
    const brand = await textLayer('VOZ DO PROFESSOR\n@voz.professor', {
      width: 560,
      height: 90,
      color: '#ffffff',
      bold: true,
      sizes: [24],
    });
    const label = await textLayer(scene.label, {
      width: 600,
      height: 45,
      color: '#f69aab',
      bold: true,
      sizes: [18],
    });
    const foot = await textLayer(
      `${record.sourceName || record.source}\nImagens ilustrativas · Créditos na legenda`,
      { width: 590, height: 95, color: '#dddddd', sizes: [17, 15] },
    );
    const frame = join(temp, `scene-${i}.jpg`);
    frames.push(frame);
    await sharp(bg)
      .composite([
        { input: shade, left: 0, top: 0 },
        { input: brand.data, left: 48, top: 88 },
        { input: label.data, left: 48, top: 700 - title.info.height },
        { input: title.data, left: 48, top: 770 - title.info.height },
        { input: foot.data, left: 48, top: 1085 },
      ])
      .jpeg({ quality: 90 })
      .toFile(frame);
  }
}
