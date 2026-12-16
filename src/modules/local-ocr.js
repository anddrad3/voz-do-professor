import { createWorker } from 'tesseract.js';
import workerPath from 'tesseract.js/dist/worker.min.js?url';
import corePath from 'tesseract.js-core/tesseract-core-lstm.wasm.js?url';

export async function readPrint(file) {
  if (!['image/png', 'image/jpeg'].includes(file.type) || file.size > 6000000)
    throw Error('Use uma imagem PNG ou JPEG de até 6 MB.');
  const image = await createImageBitmap(file);
  if (image.width * image.height > 16000000) {
    image.close();
    throw Error('Selecione uma imagem de até 16 megapixels.');
  }
  const canvas = document.createElement('canvas'),
    scale = Math.min(1, 2400 / Math.max(image.width, image.height));
  canvas.width = image.width * scale;
  canvas.height = image.height * scale;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = 'white';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  image.close();
  const langPath = location.origin + import.meta.env.BASE_URL + 'assets';
  const worker = await createWorker('por', 1, {
    langPath,
    workerPath,
    corePath,
    workerBlobURL: false,
    cacheMethod: 'none',
  });
  try {
    const result = await worker.recognize(canvas);
    return [result.data.text.slice(0, 12000)];
  } finally {
    await worker.terminate();
  }
}
