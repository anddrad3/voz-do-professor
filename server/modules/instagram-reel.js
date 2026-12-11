// Local, deterministic composition. No generative API, narration or remote input.
import { spawn } from 'node:child_process';
import { mkdtemp, rm, copyFile, stat, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { subtitle } from './instagram-copy.js';
import { fileURLToPath } from 'node:url';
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
    await new Promise((done, reject) => {
      const child = spawn(
        process.execPath,
        [
          '--max-old-space-size=40',
          fileURLToPath(new URL('../../scripts/instagram-reel-frames.mjs', import.meta.url)),
        ],
        {
          windowsHide: true,
          stdio: ['pipe', 'ignore', 'pipe'],
          env: {
            PATH: process.env.PATH,
            SystemRoot: process.env.SystemRoot,
            HOME: process.env.HOME,
            LANG: 'C.UTF-8',
            VIPS_CONCURRENCY: '1',
            MALLOC_ARENA_MAX: '2',
          },
        },
      );
      let error = '';
      child.stderr.on('data', (chunk) => {
        if (error.length < 2000) error += chunk;
      });
      const timer = setTimeout(() => {
        child.kill('SIGKILL');
        reject(Error('Tempo de composição dos quadros excedido.'));
      }, 30000);
      child.once('error', () => {
        clearTimeout(timer);
        reject(Error('Compositor indisponível.'));
      });
      child.once('exit', (code) => {
        clearTimeout(timer);
        if (code !== 0) diagnostics(error);
        code === 0 ? done() : reject(Error('Falha na composição dos quadros.'));
      });
      child.stdin.on('error', () => {});
      child.stdin.end(JSON.stringify({ record, temp, photoPaths }));
    });
    for (let i = 0; i < scenes.length; i++) frames.push(join(temp, `scene-${i}.jpg`));
    const args = [
      '-cpucount',
      '1',
      '-filter_threads',
      '1',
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
      'scale=720:1280:out_range=tv,format=yuv420p,fps=24',
      'volume=0.55,afade=t=in:st=0:d=0.6,afade=t=out:st=22.5:d=1.5',
    ];
    args.push(
      '-vf',
      filters[0],
      '-af',
      filters[1],
      '-map',
      '0:v:0',
      '-map',
      '1:a:0',
      '-c:v',
      'libx264',
      '-preset',
      'veryfast',
      '-tune',
      'zerolatency',
      '-x264-params',
      'ref=1:rc-lookahead=0:sync-lookahead=0',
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
        env: {
          PATH: process.env.PATH,
          SystemRoot: process.env.SystemRoot,
          HOME: process.env.HOME,
          LANG: 'C.UTF-8',
          MALLOC_ARENA_MAX: '2',
          OMP_NUM_THREADS: '1',
        },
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
      child.once('exit', (code, signal) => {
        clearTimeout(timeout);
        if (code !== 0)
          diagnostics(`exit=${code} signal=${signal || 'none'} ${diagnostic.slice(0, 4000)}`);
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
