import { resolve } from 'node:path';
let text = '';
for await (const chunk of process.stdin) {
  text += chunk;
  if (text.length > 50000) throw new Error('Entrada excedeu limite.');
}
const record = JSON.parse(text);
const photoPath =
  /^[a-f0-9]{40}\.jpg$/.test(record.image || '') && record.imageCredit
    ? resolve(process.env.MEDIA_PATH || 'data/media', record.image)
    : /^[a-f0-9]{64}\.jpg$/.test(record.illustration?.file || '') &&
        record.illustration?.license === 'CC0 1.0'
      ? resolve(
          process.env.INSTAGRAM_MEDIA_PATH || 'data/instagram',
          'sources',
          record.illustration.file,
        )
      : undefined;
if (record.instagramFormat === 'reel') {
  const { renderReel } = await import('../server/modules/instagram-reel.js');
  await renderReel(record, process.argv[2]);
} else {
  if(!photoPath)throw Error('Uma fotografia autorizada é obrigatória.');
  const { renderPost } = await import('../server/modules/instagram-image.js');
  await renderPost(record, process.argv[2], { photoPath });
}
