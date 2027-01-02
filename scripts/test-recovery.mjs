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
    let ticket;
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
        const body = r.request().postDataJSON();
        if (step === 'request') {
          assert.deepEqual(Object.keys(body), ['identifier']);
        } else {
          assert.equal(body.ticket, ticket, 'A etapa deve usar o último ticket emitido');
          assert.deepEqual(Object.keys(body).sort(), [step === 'password' ? 'password' : 'code', 'ticket']);
        }
        seen.push(step);
        if (width === 1920 && step === 'email' && body.code === '00000000') {
          return r.fulfill({ status: 429, json: { error: 'Limite de tentativas.' } });
        }
        if (width === 390 && step === 'email' && body.code === '00000000') {
          return r.fulfill({
            status: 400,
            json: { error: 'Código inválido, vencido ou já usado. Solicite outro em Enviar de novo.' },
          });
        }
        if (width === 1366 && step === 'factor' && body.code === '000000') {
          return r.fulfill({ status: 400, json: { error: 'Código do autenticador inválido.' } });
        }
        ticket = crypto.randomUUID();
        const next = {
          request: 'email',
          email: width === 768 ? 'password' : 'factor',
          factor: 'password',
        };
        return r.fulfill({
          json:
            step === 'password'
              ? { ok: true, notified: width !== 768 }
              : {
                  stage: next[step],
                  ticket,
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
    const code = f.locator('[name=code]');
    const alert = f.getByRole('alert');
    if (width === 1920) {
      await code.fill('00000000');
      await submit();
      const restart = f.locator('[data-restart]');
      await alert.filter({ hasText: '15 minutos' }).waitFor();
      assert.equal(await f.locator('input').count(), 0);
      assert.equal(await resend.count(), 0);
      await p.clock.fastForward(899000);
      assert.ok(await restart.isDisabled());
      await p.clock.fastForward(2000);
      await restart.click();
      await f.locator('[name=identifier]').fill('unit-user');
      await submit();
      await resend.waitFor();
    }
    if (width === 390) {
      await code.fill('00000000');
      await submit();
      await alert.filter({ hasText: 'Enviar de novo' }).waitFor();
      assert.ok(await resend.isDisabled());
      await p.clock.fastForward(61000);
      await resend.click();
      await f.locator('[data-sent]').filter({ hasText: 'mais recente' }).waitFor();
      assert.equal(await code.inputValue(), '');
      assert.ok(await alert.isHidden());
      assert.ok(await resend.isDisabled());
    }
    await check();
    await code.fill('00000001');
    await submit();
    if (width !== 768) {
      await f.locator('[data-alternative]').waitFor();
      await check();
      if (width === 390) {
        await f.locator('[data-alternative]').click();
        await code.fill('A'.repeat(24));
      } else {
        if (width === 1366) {
          await code.fill('000000');
          await submit();
          await alert.filter({ hasText: 'autenticador inválido' }).waitFor();
          assert.ok(await f.locator('[data-alternative]').isEnabled());
        }
        await code.fill('111111');
      }
      await submit();
    }
    await f.locator('[data-suggest]').click();
    await check();
    await submit();
    await f.getByRole('heading', { name: 'Senha alterada' }).waitFor();
    assert.equal(await f.getByText(/Não conseguimos enviar o aviso/).count(), width === 768 ? 1 : 0);
    assert.equal(await f.locator('input').count(), 0);
    assert.deepEqual(seen, [
      'request',
      ...(width === 390 || width === 1920 ? ['email', 'request'] : []),
      'email',
      ...(width === 1366 ? ['factor'] : []),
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
