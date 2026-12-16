import { chromium, firefox, webkit } from 'playwright-core';
import { once } from 'node:events';
import { mkdirSync } from 'node:fs';
mkdirSync('tmp/japonesa/browser', { recursive: true });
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

import { readFileSync } from 'node:fs';
const axe = readFileSync(new URL('../node_modules/axe-core/axe.min.js', import.meta.url), 'utf8');
let failures = 0;
for (const [engine, params] of [
  [chromium, { executablePath: chrome }],
  [firefox, {}],
  [webkit, {}],
]) {
  let browser;
  try {
    browser = await engine.launch({ headless: true, ...params });
    for (const width of [390, 1280]) {
      const p = await browser.newPage({
        viewport: { width, height: 844 },
        colorScheme: width === 390 ? 'dark' : 'light',
        reducedMotion: 'reduce',
      });
      p.setDefaultTimeout(7000);
      p.on('pageerror', (e) => {
        failures++;
        console.log('PAGE ERROR', engine.name(), e.message.slice(0, 96));
      });
      await p.route('**/*', (r) =>
        new URL(r.request().url()).origin === host ? r.continue() : r.abort(),
      );
      const start = Date.now();
      await p.goto(host + '/voz-do-professor/#/perfil');
      await p.waitForSelector('[data-form=member-register]');
      console.log('ready', engine.name(), width, Date.now() - start);
      await p.locator('[data-form=member-login] input').first().click();
      if (await p.locator('[data-accept-terms]').isVisible())
        await p.locator('[data-accept-terms]').click();
      await p.click('[data-action=search]');
      if (await p.locator('#dialog[open]').count()) throw Error('modal');
      await p.fill('#site-search', 'história');
      await p.keyboard.press('Enter');
      await p.waitForURL('**/#/busca/**');
      for (const [path, css] of [
        ['perfil', '[data-form=member-register]'],
        ['academia', '[data-discover]'],
        ['mapa', '[data-graph] [data-n]'],
        ['assistente/contests', '[data-reader]'],
      ]) {
        await p.goto(host + '/voz-do-professor/#/' + path);
        await p.waitForSelector(css, { state: 'attached' });
        if (path === 'assistente/contests') await p.click('[data-reader] summary');
        if (path === 'academia') await p.click('details:has([data-discover]) summary');
        if (path === 'mapa') {
          await p.fill('[data-find] [name=q]', 'escolas');
          await p.click('[data-find] button');
          await p.click('[data-target-id]');
          await p.waitForSelector('[data-route] ol');
        }
        const over = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
        if (over > 0) {
          failures++;
          console.log('overflow', engine.name(), width, path, over);
        }
        if (engine === chromium) {
          await p.evaluate(axe);
          const issues = await p.evaluate(async () =>
            (
              await window.axe.run(document.querySelector('#main'), {
                runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] },
              })
            ).violations.map((v) => [v.id, v.nodes.length, v.nodes[0].target.join(' ')]),
          );
          if (issues.length) failures++;
          console.log('axe', path, width, JSON.stringify(issues));
          await p.screenshot({
            path: 'tmp/japonesa/browser/' + path.replace('/', '-') + width + '.png',
          });
        }
      }
      await p.close();
    }
  } catch (e) {
    failures++;
    console.log('FAILED', engine.name(), e.message.slice(0, 340));
  } finally {
    await browser?.close();
  }
}
server.close();
db.close();
console.log('failures', failures);
process.exitCode = failures ? 1 : 0;
