// Stateless, single-encoder Render service. No database, arbitrary URLs, or Meta access.
import express from 'express';
import { createHash, createHmac, createPublicKey, randomBytes, verify } from 'node:crypto';
import { mkdtemp, rm, writeFile, access, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { pathToFileURL } from 'node:url';
import { renderReel } from '../../server/modules/instagram-reel.js';

const hash = (data) => createHash('sha256').update(data).digest('hex');
const validText = (s, max) => typeof s === 'string' && s.trim().length && s.length <= max;
function inputs(body) {
  const { title, summary, sourceName, images } = body;
  if (
    !validText(title, 320) ||
    !validText(summary, 2400) ||
    !validText(sourceName, 150) ||
    !Array.isArray(images) ||
    images.length !== 3
  )
    throw Error();
  const photos = images.map((value) => {
    if (!validText(value, 3000000)) throw Error();
    const buf = Buffer.from(value, 'base64');
    if (buf.length < 64 || buf.readUInt16BE() !== 0xffd8 || buf.toString('base64') !== value)
      throw Error();
    return buf;
  });
  if (new Set(photos.map(hash)).size !== 3) throw Error();
  return { record: { title, summary, sourceName }, photos };
}
export function service({ key, audio, ffmpeg, clock = Date.now, encode = renderReel }) {
  if (!/^[a-f0-9]{64}$/.test(key || '')) throw Error('Chave de renderização ausente ou inválida.');
  const verifier = createPublicKey({
    key: Buffer.from('302a300506032b6570032100' + key, 'hex'),
    type: 'spki',
    format: 'der',
  });
  const mediaSecret = randomBytes(32);
  const app = express(),
    jobs = new Map();
  let busy = false;
  app.disable('x-powered-by');
  app.use((req, res, next) => {
    res.set({
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
    });
    next();
  });
  app.get('/health', (_, res) => res.json({ ok: true }));
  app.get('/media/:id.mp4', (req, res) => {
    const job = jobs.get(req.params.id);
    if (!job || !job.ready || job.expires <= clock()) return res.sendStatus(404);
    res.sendFile(job.file, { cacheControl: false, lastModified: false });
  });
  function authorize(req, res, next) {
    const ts = req.get('X-Voz-Time') || '',
      digest = req.get('X-Voz-Hash') || '',
      sig = req.get('X-Voz-Signature') || '';
    if (
      !/^\d{10}$/.test(ts) ||
      Math.abs(clock() / 1000 - Number(ts)) > 180 ||
      !/^[a-f0-9]{64}$/.test(digest) ||
      !/^[a-f0-9]{128}$/.test(sig) ||
      !verify(null, Buffer.from('v1:' + ts + ':' + digest), verifier, Buffer.from(sig, 'hex'))
    )
      return res.sendStatus(401);
    next();
  }
  app.post(
    '/v1/render',
    authorize,
    express.raw({ type: 'application/json', limit: 9200000, inflate: false }),
    async (req, res) => {
      if (!Buffer.isBuffer(req.body) || hash(req.body) !== req.get('X-Voz-Hash'))
        return res.sendStatus(400);
      const digest = req.get('X-Voz-Hash');
      const id = createHmac('sha256', mediaSecret).update(digest).digest('hex');
      const existing = jobs.get(id);
      if (existing && existing.ready && existing.expires > clock() + 300000)
        return res.json({ id, digest, expires: existing.expires });
      if (busy || jobs.size >= 8 || existing) return res.sendStatus(429);
      let data;
      try {
        data = inputs(JSON.parse(req.body.toString('utf8')));
      } catch {
        return res.sendStatus(422);
      }
      busy = true;
      let dir;
      try {
        dir = await mkdtemp(join(tmpdir(), 'voz-reel-'));
        const photoPaths = data.photos.map((_, i) => join(dir, i + '.jpg'));
        await Promise.all(
          data.photos.map((buf, i) => writeFile(photoPaths[i], buf, { mode: 0o600 })),
        );
        const file = join(dir, 'final.mp4');
        await encode(data.record, file, { photoPaths, audio, ffmpeg });
        await Promise.all(
          [...photoPaths, join(dir, 'final.jpg')].map((p) => rm(p, { force: true })),
        );
        const expires = clock() + 7200000;
        jobs.set(id, { file, ready: true, expires });
        setTimeout(() => {
          jobs.delete(id);
          void rm(dir, { recursive: true, force: true }).catch(() => {});
        }, 7200000).unref();
        return res.json({ id, digest, expires });
      } catch {
        if (dir) await rm(dir, { recursive: true, force: true }).catch(() => {});
        res.sendStatus(503);
      } finally {
        busy = false;
      }
    },
  );
  app.use((err, req, res, next) => {
    if (!res.headersSent) res.sendStatus(err.status === 413 ? 413 : 400);
    else next(err);
  });
  return app;
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  let audio = process.env.INSTAGRAM_REEL_AUDIO;
  const ffmpeg = process.env.INSTAGRAM_FFMPEG_PATH;
  if (process.env.REEL_AUDIO_BASE64_FILE) {
    const encoded = await readFile(process.env.REEL_AUDIO_BASE64_FILE, 'utf8');
    const bytes = Buffer.from(encoded.trim(), 'base64');
    if (bytes.length < 1024 || bytes.toString('base64') !== encoded.trim())
      throw Error('Trilha inválida.');
    audio = join(await mkdtemp(join(tmpdir(), 'voz-audio-')), 'track.mp3');
    await writeFile(audio, bytes, { mode: 0o600 });
  }
  await Promise.all([access(audio), access(ffmpeg)]);
  const server = service({ key: process.env.REEL_VERIFY_KEY, audio, ffmpeg }).listen(
    Number(process.env.PORT) || 10000,
    '0.0.0.0',
  );
  server.requestTimeout = 45000;
  server.headersTimeout = 15000;
}
