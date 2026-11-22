import { renderPost } from '../server/modules/instagram-image.js';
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
    : undefined;
await renderPost(record, process.argv[2], { photoPath });
