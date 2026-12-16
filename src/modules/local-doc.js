import { getDocument, GlobalWorkerOptions } from 'pdfjs-dist';
import worker from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
GlobalWorkerOptions.workerSrc = worker;
const invalid = () => Error('Escolha um PDF válido, sem senha, de até 12 MB.');
export async function readPdf(file, { images = false } = {}) {
  if (!file || file.size > 12 * 1024 * 1024) throw invalid();
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (!new TextDecoder().decode(bytes.slice(0, 5)).startsWith('%PDF-')) throw invalid();
  const task = getDocument({
    data: bytes,
    isEvalSupported: false,
    disableAutoFetch: true,
    disableStream: true,
    useWorkerFetch: false,
    enableXfa: false,
    useWasm: false,
    maxImageSize: 12000000,
    useSystemFonts: true,
  });
  try {
    const pdf = await task.promise;
    if (pdf.numPages > (images ? 25 : 160))
      throw Error(
        images
          ? 'Para mais de 25 páginas, informe o link do repositório.'
          : 'Selecione um trecho de até 160 páginas.',
      );
    const pages = [],
      scans = [];
    let bytes = 0;
    for (let i = 1; i <= pdf.numPages; i++) {
      const page = await pdf.getPage(i);
      const content = await page.getTextContent();
      pages.push(
        content.items
          .map((x) => x.str || '')
          .join(' ')
          .replace(/\s+/g, ' ')
          .slice(0, 12000),
      );
      if (images) {
        const canvas = document.createElement('canvas'),
          v = page.getViewport({ scale: 1 });
        const viewport = page.getViewport({ scale: 1470 / Math.max(v.width, v.height) });
        canvas.width = viewport.width;
        canvas.height = viewport.height;
        await page.render({ canvasContext: canvas.getContext('2d'), viewport }).promise;
        const img = canvas.toDataURL('image/jpeg', 0.82).split(',')[1];
        bytes += img.length;
        if (bytes > 3250000)
          throw Error('Arquivo muito denso. Use um link autorizado ou uma versão menor.');
        scans.push(img);
        canvas.width = canvas.height = 0;
      }
      page.cleanup();
    }
    return { pages, scans };
  } finally {
    await task.destroy();
  }
}
