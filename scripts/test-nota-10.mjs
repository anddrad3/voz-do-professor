// Use VITE_BASE_PATH=/ no build. Servidor, e-mail, geolocalização e usuários reais não são acessados.
import { defaultFeatures } from '../shared/features.js';
import { TERMS_VERSION } from '../shared/terms.js';

import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
const browser = await chromium.launch({
  args: ['--enable-unsafe-swiftshader'],
  executablePath:
    process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe',
});
try {
  let logged = false,
    saved = null,
    encrypted = false,
    city = 'Exterior';
  const pages = [];
  const testKey = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, [
    'deriveBits',
  ]);
  const publicKey = Buffer.from(await crypto.subtle.exportKey('spki', testKey.publicKey)).toString(
    'base64url',
  );
  const p = await browser.newPage({
    viewport: { width: 390, height: 810 },
    hasTouch: true,
    colorScheme: 'dark',
    reducedMotion: 'reduce',
  });
  const settle = () => p.waitForTimeout(250);
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.name));
  await p.addInitScript(() => {
    window.perf = { lcp: null, cls: 0 };
    new PerformanceObserver((list) => {
      for (const e of list.getEntries()) window.perf.lcp = e.startTime;
    }).observe({ type: 'largest-contentful-paint', buffered: true });
    new PerformanceObserver((list) => {
      for (const e of list.getEntries()) if (!e.hadRecentInput) window.perf.cls += e.value;
    }).observe({ type: 'layout-shift', buffered: true });
  });
  await p.route('http://127.0.0.1:5173/**', async (r) => {
    const f = new URL(r.request().url()).pathname;
    if (f.startsWith('/api/')) return r.fulfill({ json: [] });
    try {
      await r.fulfill({ path: 'dist' + (f === '/' ? '/index.html' : f) });
    } catch {
      await r.fulfill({ status: 404, body: '' });
    }
  });
  await p.route(/https?:\/\/(?!127\.0\.0\.1)/, (r) => r.abort());
  await p.route('**/api/**', async (r) => {
    const u = new URL(r.request().url());
    if (u.pathname === '/api/record/synthetic') return r.fulfill({ json: story });
    if (u.pathname === '/api/records/story') return r.fulfill({ json: published ? [story] : [] });
    if (u.pathname.endsWith('/member/logout')) {
      logged = false;
      return r.fulfill({ json: { ok: true } });
    }

    if (u.pathname === '/api/member/session')
      return r.fulfill({
        json: logged
          ? {
              user: {
                username: 'Teste',
                id: 'synthetic',
                registration: city,
                termsVersion: TERMS_VERSION,
              },
              mfaAvailable: true,
              idleDeadline: Date.now() + 900000,
            }
          : { user: null },
      });
    if (u.pathname === '/api/member/space') {
      if (r.request().method() === 'PUT') saved = r.request().postDataJSON().payload;
      return r.fulfill({ json: { revision: 1, payload: saved, owner: true } });
    }
    if (u.pathname === '/api/member/inbox-key')
      return r.fulfill({ json: { keyId: 'fixture', publicKey } });
    if (u.pathname.startsWith('/api/member/submissions/') && r.request().method() === 'POST') {
      encrypted =
        !!r.request().postDataJSON().envelope && !r.request().postData().includes('relato local');
      return r.fulfill({ json: { ok: true } });
    }
    if (u.pathname === '/api/member/submissions' || u.pathname.includes('/api/records'))
      return r.fulfill({ json: [] });
    if (r.request().method() !== 'GET') return r.fulfill({ status: 204, body: '' });
    if (u.pathname === '/api/config')
      return r.fulfill({
        json: {
          features: { ...defaultFeatures(), members: true, ai: true, agent: true },
          ai: { enabled: true },
        },
      });
    if (u.pathname === '/api/catalog/content') pages.push(u.search);
    if (u.pathname === '/api/catalog/content')
      return r.fulfill({
        json: {
          items: [
            {
              id: 'teste',
              title: 'Ensino público',
              kind: 'content',
              type: 'Notícia',
              body: 'Conteúdo para teste local.',
              sourceName: 'Teste',
              sourceDate: '2026-12-30',
            },
          ],
          page: 1,
          pages: 1,
          total: 1,
        },
      });
    return r.fulfill({ json: [] });
  });
  p.setDefaultTimeout(6000);
  const l = (s) => p.locator(s).first();

  const base = 'http://127.0.0.1:5173/#/';
  const go = async (name) => p.goto(base + name);
  let published = false;
  const story = {
    kind: 'story',
    id: 'synthetic',
    title: 'Teste da prévia de leitura',
    body: 'Este relato local é fictício, sem dados de alunos. Texto apenas para conferir a apresentação.',
    categories: ['Saúde mental'],
    anonymous: true,
    sourceDate: '2026-12-30',
    firstPublishedAt: '2026-12-30T10:00:00Z',
  };
  const tap = l('#tap-bigode'),
    mode = () => l('#companion').getAttribute('data-mode');
  for (const width of [390, 360]) {
    await p.setViewportSize({ width, height: 810 });
    for (let i = 0; i < Number(process.env.TOUCH_RUNS || 2); i++) {
      await go('direitos');
      await p.reload();
      await tap.waitFor();
      if (i === 0) {
        await p.waitForTimeout(650);
        await tap.evaluate((el) =>
          el.addEventListener(
            'pointerdown',
            () => {
              const start = performance.now();
              requestAnimationFrame(() =>
                requestAnimationFrame(() => (window.perf.tap = performance.now() - start)),
              );
            },
            { once: true },
          ),
        );
      }
      await tap.tap();
      if (i === 0) {
        await p.waitForTimeout(450);
        const perf = await p.evaluate(() => window.perf);
        console.log('Laboratório local, px e ms', width, perf);
        assert.ok(
          perf.lcp > 0 && perf.lcp <= 2500 && perf.cls < 0.1 && perf.tap > 0 && perf.tap <= 200,
        );
      }
      assert.equal(await l('.agent-status').textContent(),'');
      assert.ok((await mode()) && (await mode()) !== 'menu');
    }
    console.log('Toque confirmado', width);
  }
  await p.keyboard.press('Escape');
  await p.setViewportSize({ width: 320, height: 520 });
  await p.reload();
  await l('#navigation a').waitFor();
  await p.keyboard.press('Tab');
  assert.ok(await p.evaluate(() => document.activeElement.matches(':focus-visible')));
  assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await p.setViewportSize({ width: 360, height: 810 });
  logged = true;
  for (city of ['Exterior', 'Franca · SP', 'Recife · PE']) {
    await p.reload();
    await l('.news-card h3').waitFor();
    assert.equal(await l('.news-card h3').innerText(), 'Ensino público');
    assert.equal(await p.locator('dialog[open],.terms-gate').count(), 0);
  }
  assert.equal(new Set(pages).size, 1);
  assert.equal(pages[0], '?page=1');
  logged = false;
  await go('perfil/cadastro');
  await p.reload();
  await l('[data-show-terms]').click();
  assert.equal(await l('input[name=terms]').isChecked(), false);
  await l('[data-show-terms]').click();
  await l('[data-form=member-register] button.primary').click();
  await p.waitForTimeout(500);
  await l('.registration-error').waitFor();
  await l('[name=signupState]').selectOption('SP');
  await p.waitForFunction(() => document.querySelector('#signup-cities').options.length > 100);
  await l('[name=signupCity]').fill('Franca');
  await p.evaluate(() => scrollTo(0, 0));
  await settle();
  await go('termos');
  await l('.publication-thread').waitFor();
  logged = true;
  await go('perfil');
  await p.reload();
  await l('.room-editor').waitFor();
  // Uma resposta antiga da sala não pode reativar a gestão.
  assert.equal(await p.locator('.owner-panel, [data-owner-visibility], iframe[src*="gestao"]').count(), 0);
  assert.equal(await p.locator('.terms-gate').count(), 0);
  await settle();
  await l('[data-photo-editor]').click();
  await l('#crop-file').setInputFiles('public/instagram-profile.jpg');
  await l('[data-photo-apply]').click();
  await p.waitForFunction(
    () => document.querySelector('[data-photo-preview] img')?.naturalWidth === 512,
  );
  await l('[data-remove-photo]').click();
  assert.equal(await p.locator('[data-photo-preview] img').count(), 0);
  await l('[data-remove-photo]').click();
  assert.equal(await p.locator('[data-photo-preview] img').count(), 1);

  await p.reload();
  await l('.room-editor').waitFor();
  await go('voz');
  await l('[data-action=new-story]').click();
  const form = l('[data-form=member-story]');
  await form.waitFor();
  assert.equal(await form.locator('[name=categories]').count(), 50);
  await form.locator('[name=title]').fill(story.title);
  await form.locator('[name=body]').fill(story.body);
  await form.locator('[name=categories]').first().check({ force: true });
  await settle();
  await form.locator('[name=consent]').check({ force: true });
  await form.evaluate((f) => f.requestSubmit());
  await p.waitForTimeout(600);
  assert.ok(encrypted);
  published = true;
  await p.reload();
  await l('.vz-card').waitFor();
  await settle();
  await l('.vz-card h3 a').click();
  await l('[data-vz-ouvir]').waitFor();
  await settle();
  await p.evaluate(() => {
    window.speechSynthesis.speak = () => (window.spoken = true);
  });
  await l('[data-vz-ouvir]').click();
  assert.ok(await p.evaluate(() => window.spoken));
  await l('[data-action=favorite]').click();
  await p.waitForTimeout(500);
  assert.ok(saved);
  await l('[data-action=citation]').click();
  console.log('OK envio cifrado, mural, leitura, síntese simulada, salvar e citar');
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
