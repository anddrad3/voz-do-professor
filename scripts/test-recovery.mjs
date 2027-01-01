// Local build + simulated mail. No connection to external hosts.
import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
import { defaultFeatures } from '../shared/features.js';
const browser = await chromium.launch({
  executablePath:
    process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe',
});
try {
  for (const width of [390, 768, 1366, 1920]) {
    const p = await browser.newPage({
      viewport: { width, height: 844 },
      colorScheme: width < 800 ? 'dark' : 'light',
      hasTouch: width < 800,
      reducedMotion: 'reduce',
    });
    const errors = [],
      seen = [];
    p.on('pageerror', (e) => errors.push(e.name));
    p.setDefaultTimeout(6500);
    const origin = 'http://127.0.0.1:5173';
    await p.clock.install();
    await p.route('**/*', async (r) => {
      const u = new URL(r.request().url());
      if (u.origin !== origin) return r.abort();
      const path = u.pathname;
      if (!path.startsWith('/api/')) {
        try {
          return await r.fulfill({ path: 'dist' + (path === '/' ? '/index.html' : path) });
        } catch {
          return r.fulfill({ status: 404, body: '' });
        }
      }
      if (path === '/api/config')
        return r.fulfill({ json: { features: { ...defaultFeatures(), members: true } } });
      if (path === '/api/member/session')
        return r.fulfill({ json: { user: null, recoverySteps: true } });
      if (path.startsWith('/api/member/recovery/')) {
        const step = path.split('/').pop();
        assert.equal(u.search, '');
        assert.equal(r.request().method(), 'POST');
        seen.push(step);
        const next = {
          request: 'email',
          email: width === 768 ? 'password' : 'factor',
          factor: 'password',
        };
        return r.fulfill({
          json:
            step === 'password'
              ? { ok: true, notified: true }
              : {
                  stage: next[step],
                  ticket: crypto.randomUUID(),
                  message: 'Se existir uma conta com esses dados, o código chega em até 2 minutos',
                },
        });
      }
      return r.fulfill({ json: [] });
    });
    await p.goto(origin + '/#/perfil');
    await p.getByRole('link', { name: 'Esqueci minha senha' }).click();
    const f = p.locator('[data-form=member-recovery]');
    const submit = () => f.locator('button[type=submit]').click();
    const check = async () =>
      assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    await f.locator('[name=identifier]').fill(width < 800 ? 'unit@example.invalid' : 'unit-user');
    await check();
    await submit();
    const resend = f.locator('[data-send-again]');
    await resend.waitFor();
    assert.ok(await resend.isDisabled());
    if (width === 390) {
      await p.clock.fastForward(61000);
      await resend.click();
      await f.locator('[data-sent]').filter({hasText:'mais recente'}).waitFor();
    }
    await check();
    const code = f.locator('[name=code]');
    await code.fill('00000001');
    await submit();
    if (width !== 768) {
      await f.locator('[data-alternative]').waitFor();
      await check();
      if (width === 390) {
        await f.locator('[data-alternative]').click();
        await code.fill('A'.repeat(24));
      } else await code.fill('111111');
      await submit();
    }
    await f.locator('[data-suggest]').click();
    await check();
    await submit();
    await f.getByRole('heading', { name: 'Senha alterada' }).waitFor();
    assert.deepEqual(seen, [
      'request',
      ...(width === 390 ? ['request'] : []),
      'email',
      ...(width !== 768 ? ['factor'] : []),
      'password',
    ]);
    assert.deepEqual(errors, []);
    console.log('OK recuperação local', width);
    await p.close();
  }
} finally {
  await browser.close();
}
