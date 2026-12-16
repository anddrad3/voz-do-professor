import { chromium } from 'playwright-core';
import { once } from 'node:events';
import assert from 'node:assert/strict';
const chrome = process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
process.env = {
  PATH: process.env.PATH,
  SystemRoot: process.env.SystemRoot,
  TEMP: process.env.TEMP,
  NODE_ENV: 'development',
  BASE_PATH: '/voz-do-professor',
  ADMIN_WEB_ENABLED: 'false',
  DEMO_MODE: 'false',
  AI_ENABLED: 'false',
};
const { openDatabase } = await import('../server/db.js');
const { createApp } = await import('../server/app.js');
const { settings, setFeatures } = await import('../server/modules/settings.js');
const db = openDatabase(':memory:');
setFeatures(db, {
  ...settings(db).features,
  agent: true,
  members: true,
  ai: true,
  academic: true,
  archive: true,
  knowledge: true,
});
const server = createApp(db).listen(0, '127.0.0.1');
await once(server, 'listening');
const host = 'http://127.0.0.1:' + server.address().port;
const browser = await chromium.launch({ executablePath: chrome, headless: true });
try {
  const p = await browser.newPage({
    viewport: { width: 390, height: 820 },
    reducedMotion: 'reduce',
  });
  p.on('console', (m) => {
    if (m.type() === 'error') console.log(m.text().slice(0, 140));
  });
  p.on('pageerror', (e) => console.log(e.message.slice(0, 160)));
  p.on('response', (r) => {
    if (r.status() >= 400) console.log(r.status(), r.url().slice(-65));
  });
  await p.route('**/*', (r) =>
    new URL(r.request().url()).origin === host ? r.continue() : r.abort(),
  );
  await p.goto(host + '/voz-do-professor/#/assistente/contests');
  await p.waitForSelector('[data-reader]', { timeout: 5000 });
  const { jsPDF } = await import('jspdf');
  const pdf = new jsPDF();
  pdf.text('Professor de Historia: prova de conhecimentos e requisitos.', 12, 20);
  await p
    .locator('[data-doc]')
    .setInputFiles({
      name: 'edital.pdf',
      mimeType: 'application/pdf',
      buffer: Buffer.from(pdf.output('arraybuffer')),
    });
  await p.waitForFunction(
    () => !document.querySelector('[data-read-status]').textContent.includes('Lendo'),
    null,
    { timeout: 16000 },
  );
  assert.match(await p.locator('[data-excerpt]').inputValue(), /Historia/);
  const img = await p.evaluate(() => {
    const c = document.createElement('canvas');
    c.width = 840;
    c.height = 150;
    const x = c.getContext('2d');
    x.fillStyle = 'white';
    x.fillRect(0, 0, 840, 150);
    x.font = '54px Arial';
    x.fillStyle = 'black';
    x.fillText('Ensino e cultura', 40, 95);
    return c.toDataURL().split(',')[1];
  });
  await p
    .locator('[data-doc]')
    .setInputFiles({ name: 'doc.png', mimeType: 'image/png', buffer: Buffer.from(img, 'base64') });
  await p.waitForFunction(
    () => !document.querySelector('[data-read-status]').textContent.includes('Lendo'),
    null,
    { timeout: 20000 },
  );
  assert.match(await p.locator('[data-excerpt]').inputValue(), /Ensino e cultura/);
  console.log('PDF e OCR locais OK');
} finally {
  await browser.close();
  server.close();
  db.close();
}
