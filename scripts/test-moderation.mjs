// Painel isolado, sem rede, com relatos sintéticos e relógio controlado.
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { build } from 'vite';

const [{ output }] = await build({
  configFile: false,
  logLevel: 'error',
  build: {
    write: false,
    lib: { entry: 'src/modules/community-admin.js', name: 'Community', formats: ['iife'] },
  },
});
const browser = await chromium.launch({
  executablePath:
    process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe',
});
try {
  const p = await browser.newPage();
  p.setDefaultTimeout(4000);
  await p.route('**/*', (r) => r.abort());
  await p.clock.install();
  await p.setContent('<main></main>');
  for (const path of ['src/styles.css', 'src/redesign.css']) await p.addStyleTag({ path });
  for (const item of output) {
    if (item.type === 'chunk') await p.addScriptTag({ content: item.code });
    else if (item.fileName.endsWith('.css')) await p.addStyleTag({ content: item.source });
  }
  await p.evaluate(async () => {
    window.actions = [];
    const request = async (path, data) => {
      if (path.includes('members?'))
        return { total: 0, active: 0, protected: 0, blocked: 0, pending: 1, items: [] };
      if (path.includes('?status=approved'))
        return [{ id: 'previous', created_at: Date.now(), status: 'approved', record_id: null }];
      if (path.includes('?status='))
        return [{ id: 'test-only', created_at: Date.now(), status: 'pending' }];
      if (path.endsWith('/review')) {
        actions.push(data);
        return {};
      }
      return {
        story: {
          title: 'Relato sintético',
          author: 'Teste',
          anonymous: true,
          city: '',
          state: '',
          categories: ['Inclusão'],
          body: 'Escola Teste precisa de apoio. <img src=x> teste@example.org',
        },
      };
    };
    window.render = async () => {
      document.querySelector('main').innerHTML = await Community.communityPage(request);
      Community.mountCommunity(request, render);
    };
    await render();
  });
  const read = () => p.locator('[data-read]').click();
  const approve = p.locator('[data-decision=approve]');
  await read();
  assert.equal(await p.locator('[data-reader] img, [data-inbox]').count(), 0);
  assert.equal(await p.locator('[data-reader] mark').count(), 2);
  for (const width of [390, 768, 1366, 1920]) {
    await p.setViewportSize({ width, height: 844 });
    await p.evaluate(
      (w) => (document.documentElement.dataset.theme = w < 800 ? 'light' : 'dark'),
      width,
    );
    const list = await p.locator('.review-list').boundingBox(),
      reader = await p.locator('[data-reader]').boundingBox();
    assert.ok(width > 800 ? reader.x >= list.x + list.width : reader.y >= list.y + list.height);
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  }
  assert.ok(await approve.isDisabled());
  await p.check('[name=privacyChecked]');
  assert.ok(await approve.isDisabled());
  await p.check('[name=topicsChecked]');
  await approve.click();
  await p.click('[data-undo] button');
  await p.clock.fastForward(9000);
  assert.deepEqual(await p.evaluate(() => actions), []);
  await approve.click();
  await p.clock.fastForward(9000);
  assert.deepEqual(await p.evaluate(() => actions), [
    { action: 'approve', privacyChecked: true, topicsChecked: true },
  ]);
  await read();
  p.on('dialog', (d) => d.accept('Revisar o texto'));
  await p.click('[data-decision=reject]');
  await p.evaluate(() => render());
  await p.clock.fastForward(9000);
  assert.equal(await p.evaluate(() => actions.length), 1);
  await read();
  await p.click('[data-decision=reject]');
  await p.clock.fastForward(9000);
  assert.deepEqual(await p.evaluate(() => actions[1]), {
    action: 'reject',
    note: 'Revisar o texto',
  });
  await p.click('[data-value=approved]');
  await p.click('[data-read=previous]');
  assert.equal(await p.locator('[data-reader] a').count(), 0);
  assert.match(await p.locator('[data-reader]').innerText(), /não está disponível/);
  console.log(
    'Caixa aprovada em 390, 768, 1366 e 1920 px. Conferências, destaques, cancelamento, troca de tela, aprovação e recusa OK.',
  );
} finally {
  await browser.close();
}
