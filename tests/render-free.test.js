import test from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync, createHash, sign } from 'node:crypto';
import { service } from '../hosting/render/service.mjs';
import { once } from 'node:events';
import { writeFile } from 'node:fs/promises';
import sharp from 'sharp';
test('Render isolado: autenticação, integridade, composição, Range e idempotência', async (t) => {
  const { publicKey, privateKey } = generateKeyPairSync('ed25519'),
    key = publicKey.export({ type: 'spki', format: 'der' }).subarray(-32),
    time = Date.now();
  let now = time,
    runs = 0;
  const real = !!process.env.VDP_TEST_FFMPEG;
  const app = service({
    key: key.toString('hex'),
    clock: () => now,
    audio: process.env.VDP_TEST_AUDIO,
    ffmpeg: process.env.VDP_TEST_FFMPEG,
    encode: real
      ? undefined
      : async (record, file) => {
          runs++;
          await writeFile(file, '0000ftyp0000');
        },
  });
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => server.close());
  const base = 'http://127.0.0.1:' + server.address().port;
  const images = await Promise.all(
    ['red', 'blue', 'green'].map(async (background) =>
      (
        await sharp({ create: { width: 720, height: 1280, channels: 3, background } })
          .jpeg()
          .toBuffer()
      ).toString('base64'),
    ),
  );
  const input = {
    title: 'Formação docente',
    summary: 'Teste local de renderização, sem publicação.',
    sourceName: 'Ensaio local',
    images,
  };
  async function post(data, mod = {}) {
    const body = JSON.stringify(data),
      stamp = String(Math.floor(time / 1000)),
      hash = createHash('sha256').update(body).digest('hex');
    const signature = sign(null, Buffer.from('v1:' + stamp + ':' + hash), privateKey).toString(
      'hex',
    );
    return fetch(base + '/v1/render', {
      method: 'POST',
      body,
      headers: {
        'Content-Type': 'application/json',
        'X-Voz-Time': stamp,
        'X-Voz-Hash': hash,
        'X-Voz-Signature': signature,
        ...mod,
      },
    });
  }
  assert.equal((await post(input, { 'X-Voz-Signature': '0'.repeat(64) })).status, 401);
  assert.equal((await post(input, { 'X-Voz-Signature': '0'.repeat(128) })).status, 401);
  assert.equal((await post({ ...input, images: Array(3).fill(images[0]) })).status, 422);
  const first = await post(input);
  assert.equal(first.status, 200);
  const info = await first.json();
  assert.equal(info.digest, createHash('sha256').update(JSON.stringify(input)).digest('hex'));
  assert.deepEqual(await (await post(input)).json(), info);
  if (!real) assert.equal(runs, 1);
  const url = base + '/media/' + info.id + '.mp4';
  const part = await fetch(url, { headers: { Range: 'bytes=0-11' } });
  assert.equal(part.status, 206);
  assert.equal(Buffer.from(await part.arrayBuffer()).toString('ascii', 4, 8), 'ftyp');
  now += 7201000;
  assert.equal((await post(input)).status, 401);
  assert.equal((await fetch(url)).status, 404);
});
