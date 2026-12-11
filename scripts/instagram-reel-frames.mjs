import { composeReelFrames } from '../server/modules/instagram-reel-frames.js';
let input = '';
for await (const chunk of process.stdin) {
  input += chunk;
  if (input.length > 60000) throw Error('Entrada excedeu limite.');
}
const { record, temp, photoPaths } = JSON.parse(input);
await composeReelFrames(record, temp, photoPaths);
