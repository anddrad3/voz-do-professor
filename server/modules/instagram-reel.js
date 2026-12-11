// Local, deterministic composition. No generative API, narration or remote input.
import sharp from 'sharp';
import { spawn } from 'node:child_process';
import { mkdtemp, rm, copyFile, stat, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { subtitle, textLayer } from './instagram-image.js';
export const REEL_SECONDS = 24;
export const REEL_LIMIT_BYTES = 5000000;
export function reelScenes(record) {
  return [
    { text: record.title, seconds: 7, label: 'EDUCAÇÃO EM PAUTA' },
    { text: subtitle(record), seconds: 11, label: 'ENTENDA A NOTÍCIA' },
    {
      text: 'Informação para quem ensina.\nLeia a matéria completa no Voz do Professor.',
      seconds: 6,
      label: 'FONTE E LINK NA LEGENDA',
    },
  ];
}
export function reelPhotoPaths(
  record,
  { media = 'data/media', sources = 'data/instagram/sources' } = {},
) {
  if (!Array.isArray(record.reelImages) || record.reelImages.length !== 3)
    throw Error('O Reel exige três imagens autorizadas distintas.');
  const paths = record.reelImages.map((image) => {
    if (/^[a-f0-9]{40}\.jpg$/.test(image.image || '') && image.imageCredit)
      return resolve(media, image.image);
    if (/^[a-f0-9]{64}\.jpg$/.test(image.file || '') && image.license === 'CC0 1.0')
      return resolve(sources, image.file);
    throw Error('Imagem do Reel não autorizada.');
  });
  if (new Set(paths).size !== 3) throw Error('Imagem repetida no Reel.');
  return paths;
}
export async function renderReel(
  record,
  destination,
  {
    ffmpeg = process.env.INSTAGRAM_FFMPEG_PATH,
    audio = process.env.INSTAGRAM_REEL_AUDIO,
    diagnostics = () => {},
    photoPaths = reelPhotoPaths(record, {
      media: process.env.MEDIA_PATH,
      sources: resolve(process.env.INSTAGRAM_MEDIA_PATH || 'data/instagram', 'sources'),
    }),
  } = {},
) {
  if (!ffmpeg || !audio) throw Error('Renderizador ou trilha do Reel indisponível.');
  if (photoPaths.length !== 3 || new Set(photoPaths).size !== 3)
    throw Error('Três imagens distintas são obrigatórias.');
  const temp = await mkdtemp(join(dirname(destination), 'reel-work-'));
  try {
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
    const args = [
      '-hide_banner',
      '-loglevel',
      'error',
      '-y',
      '-threads',
      '1',
      '-filter_complex_threads',
      '1',
    ];
    await writeFile(
      join(temp, 'sequence.txt'),
      scenes.map((s, i) => `file 'scene-${i}.jpg'\nduration ${s.seconds}\n`).join('') +
        "file 'scene-2.jpg'\n",
    );
    args.push('-f', 'concat', '-safe', '1', '-i', 'sequence.txt', '-i', resolve(audio));
    const filters = [
      "[0:v]fps=24,scale=736:1308:out_range=tv,crop=720:1280:x='8+7*sin(t/3)':y=14,setsar=1,format=yuv420p,fade=t=in:st=0:d=0.22,fade=t=out:st=23.78:d=0.22[outv]",
      `[1:a]atrim=0:${REEL_SECONDS},asetpts=PTS-STARTPTS,volume=0.55,afade=t=in:st=0:d=0.6,afade=t=out:st=22.5:d=1.5[outa]`,
    ];
    args.push(
      '-filter_complex',
      filters.join(';'),
      '-map',
      '[outv]',
      '-map',
      '[outa]',
      '-c:v',
      'libx264',
      '-preset',
      'veryfast',
      '-threads',
      '1',
      '-pix_fmt',
      'yuv420p',
      '-b:v',
      '700k',
      '-maxrate',
      '900k',
      '-bufsize',
      '1400k',
      '-c:a',
      'aac',
      '-b:a',
      '96k',
      '-ar',
      '44100',
      '-ac',
      '2',
      '-t',
      String(REEL_SECONDS),
      '-movflags',
      '+faststart',
      destination,
    );
    await new Promise((done, reject) => {
      const child = spawn(ffmpeg, args, {
        cwd: temp,
        windowsHide: true,
        stdio: ['ignore', 'ignore', 'pipe'],
      });
      let diagnostic = '';
      child.stderr.on('data', (chunk) => {
        if (diagnostic.length < 4000) diagnostic += chunk.toString();
      });
      const timeout = setTimeout(() => {
        child.kill('SIGKILL');
        reject(Error('Tempo máximo de composição do Reel excedido.'));
      }, 120000);
      child.once('error', () => {
        clearTimeout(timeout);
        reject(Error('FFmpeg indisponível.'));
      });
      child.once('exit', (code) => {
        clearTimeout(timeout);
        if (code !== 0) diagnostics(diagnostic.slice(0, 4000));
        code === 0 ? done() : reject(Error('Falha na composição local do Reel.'));
      });
    });
    if ((await stat(destination)).size > REEL_LIMIT_BYTES) throw Error('Reel excedeu 5 MB.');
    await copyFile(frames[0], destination.replace(/\.mp4$/, '.jpg'));
  } catch (e) {
    await rm(destination, { force: true });
    throw e;
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
}
