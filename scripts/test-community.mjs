// Run against an isolated checkout after npm run build. Never connects to a deployed app.
import { mkdir } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
const { chromium } = await import(
  pathToFileURL(resolve(process.env.PLAYWRIGHT_ENTRY || 'node_modules/playwright-core/index.mjs'))
    .href
);
import { once } from 'node:events';
import { randomBytes, generateKeyPairSync } from 'node:crypto';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';
const executablePath = process.env.CHROME_PATH;
process.env = {
  PATH: process.env.PATH,
  SystemRoot: process.env.SystemRoot,
  TEMP: process.env.TEMP,
  NODE_ENV: 'development',
  BASE_PATH: '/voz-do-professor',
  ADMIN_WEB_ENABLED: 'false',
  DEMO_MODE: 'false',
  AI_ENABLED: 'false',
  VDP_MODERATION_KEY: generateKeyPairSync('ec', {namedCurve:'prime256v1'}).privateKey.export({type:'pkcs8',format:'der'}).toString('base64url'),
};
const { openDatabase } = await import('../server/db.js');
const { createApp, createAdminApp } = await import('../server/app.js');
const { settings, setFeatures } = await import('../server/modules/settings.js');
const { passwordHash } = await import('../server/security.js');
const db = openDatabase(':memory:');
setFeatures(db, {
  ...settings(db).features,
  members: true,
  agent: true,
  academic: true,
  archive: true,
  knowledge: true,
});
const secret = () => randomBytes(24).toString('hex');
const password = secret() + 'aA1!',
  phrase2 = secret();
db.prepare('INSERT INTO admin_users VALUES(?,?,?)').run(
  'owner',
  'Gestão',
  await passwordHash(password),
);
let delivered;
const mail = {
  key: secret(),
  send: async (_, value) => {
    delivered = value;
  },
};
const a = createApp(db, { mail }).listen(0, '127.0.0.1'),
  b = createAdminApp(db).listen(0, '127.0.0.1');
await Promise.all([once(a, 'listening'), once(b, 'listening')]);
const site = (process.env.PUBLIC_ORIGIN = 'http://127.0.0.1:' + a.address().port);
const panel = (process.env.ADMIN_ORIGIN = 'http://127.0.0.1:' + b.address().port);
const browser = await chromium.launch({ executablePath, headless: true });
const dir = 'tmp/japonesa/browser/';
await mkdir(dir, { recursive: true });
const c = await browser.newContext({
  reducedMotion: 'reduce',
  viewport: { width: 1280, height: 900 },
});
const p = await c.newPage(),
  o = await c.newPage();
for (const q of [p, o]) {
  q.setDefaultTimeout(5000);
  q.on('dialog', (d) => d.accept());
  await q.route('**/*', (route) =>
    [site, panel].includes(new URL(route.request().url()).origin)
      ? route.continue()
      : route.abort(),
  );
}
const fill = async (q, form, fields) => {
  for (const [field, value] of Object.entries(fields))
    await q.fill(form + ' [name="' + field + '"]', value);
};
const click = async (q, selector) => {
  try {
    await q.locator(selector).first().click();
  } catch (e) {
    console.log('Controle não acionado', selector);
    throw e;
  }
};
const shot = async (q, name) => {
  await q.waitForTimeout(180);
  console.log(
    name,
    'overflow',
    await q.evaluate(() => document.documentElement.scrollWidth - innerWidth),
  );
  await q.screenshot({ path: dir + name + '.png' });
};
try {
  await p.goto(site + '/voz-do-professor/#/perfil');
  await p.waitForSelector('[data-form=member-register]');
  await shot(p, 'register');
  await p.locator('[data-form=member-login] input').first().click();
  if (await p.locator('[data-accept-terms]').isVisible()) await click(p, '[data-accept-terms]');
  await p.setViewportSize({ width: 390, height: 844 });
  await shot(p, 'register-mobile');
  for (const width of [390, 1280]) {
    await p.setViewportSize({ width, height: 844 });
    await click(p, '[data-action=search]');
    await p.waitForSelector('#site-search');
    assert.equal(await p.locator('#dialog[open]').count(), 0);
    assert.equal(await p.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
    await shot(p, 'inline-' + width);
    await p.fill('#site-search', 'educação');
    await click(p, '#header-query button[type=submit]');
    await p.waitForURL('**/#/busca/**');
    await p.goto(site + '/voz-do-professor/#/perfil');
    await p.waitForSelector('[data-form=member-register]');
  }
  await p.setViewportSize({ width: 390, height: 844 });
  await click(p, '[data-suggest]');
  assert.equal(
    (await p.locator('[data-form=member-register] [name=password]').inputValue()).length,
    18,
  );
  await click(p, '[data-form=member-register] [data-reveal]');
  await o.goto(panel + '/voz-do-professor/painel');
  await fill(o, '[data-form=login]', { password });
  await click(o, '[data-form=login] button');
  await click(o, '[data-tab=community]:visible');
  await o.waitForSelector('.review-filter');
  assert.equal(await o.locator('[data-inbox]').count(), 0);
  await o.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
  await shot(o, 'community-empty');
  console.log('owner inbox ok');
  const reg = '[data-form=member-register]';
  async function enterRegistration(username, pass) {
    delivered = null;
    await fill(p, reg, { username, password: pass, email: username + '@example.org' });
    await click(p, reg + ' [data-mail]');
    await p.waitForSelector(reg + ' [data-mail-status]:has-text("10 minutos")');
    await fill(p, reg, { mailCode: delivered });
  }
  await enterRegistration('professor', password);
  await click(p, reg + ' [name=terms]');
  await click(p, reg + ' button.primary');
  await p.waitForSelector('[data-form=member-unlock]');

  await fill(p, '[data-form=member-unlock]', { phrase: phrase2 });
  await click(p, '[data-form=member-unlock] button');
  await p.waitForSelector('[data-form=local-profile]');
  await p
    .locator('[data-form=member-story]')
    .evaluate((form) =>
      form.closest('article').scrollIntoView({ block: 'start', behavior: 'instant' }),
    );
  await p.evaluate(() => window.scrollBy({ top: -82, behavior: 'instant' }));
  await shot(p, 'story-empty');
  const archived = 'Notícia preservada no cofre';
  const legacy = {
    favorites: ['antiga', 'retirado'],
    savedRecords: [
      {
        id: 'antiga',
        kind: 'content',
        title: archived,
        type: 'Notícia',
        summary: 'Texto de teste.',
        updatedAt: new Date().toISOString(),
      },
      { id: 'retirado', kind: 'story', title: 'Relato retirado' },
    ],
  };
  await p.waitForSelector('[data-member-action=import-local]');
  const tooMany = JSON.stringify({ favorites: Array.from({ length: 101 }, (_, i) => String(i)) });
  await p.evaluate((raw) => localStorage.setItem('voz-local-v2', raw), tooMany);
  await click(p, '[data-member-action=import-local]');
  await p.waitForFunction(() =>
    document.querySelector('#toast')?.textContent.includes('preservada'),
  );
  assert.equal(await p.evaluate(() => localStorage.getItem('voz-local-v2')), tooMany);
  await p.evaluate((data) => localStorage.setItem('voz-local-v2', JSON.stringify(data)), legacy);
  await click(p, '[data-member-action=import-local]');
  await p.waitForSelector('[data-record="antiga"]');
  assert.equal(await p.evaluate(() => localStorage.getItem('voz-local-v2')), null);
  assert.equal(await p.locator('[data-record="retirado"]').count(), 0);
  await fill(p, '[data-form=local-profile]', { name: 'Professor', city: 'Franca' });
  await click(p, '[data-form=local-profile] button.primary');
  await p.waitForFunction(
    () =>
      document.querySelector('[data-form=local-profile] [name=city]')?.defaultValue === 'Franca',
  );
  await shot(p, 'vault-mobile');
  await click(p, '.academic details summary');
  const academia = '[data-academic-submit]:visible';
  await fill(p, academia, {
    title: 'Autor de teste',
    summary: 'Pesquisa local sobre a prática docente.',
    keywords: 'ensino; leitura',
  });
  await click(p, academia + ' [name=consent]');
  await click(p, academia + ' button');
  await p.waitForSelector('[data-acad-withdraw]');
  await click(o, '[data-tab=academic]:visible');
  await click(o, '[data-acad-admin] article input');
  await click(o, '[data-review=approved]');
  await o.waitForSelector('[data-review=approved]', { state: 'detached' });
  assert.equal(
    db
      .prepare(
        "SELECT COUNT(*) n FROM academic_entries WHERE kind='Perfil acadêmico' AND status='approved'",
      )
      .get().n,
    1,
  );
  console.log('academic review OK');
  await click(p, '[data-acad-withdraw]');
  await p.waitForSelector('[data-acad-withdraw]', { state: 'detached' });

  const story = '[data-form=member-story]';
  await fill(p, story, {
    title: 'Teste local',
    body: 'A sala de aula tem uma biblioteca que ajuda na leitura.',
  });
  await click(p, story + ' [name=categories]');
  await click(p, story + ' [name=consent]');
  await click(p, story + ' button.primary');
  await p.waitForSelector('[data-member-withdraw]');
  console.log('submitted');
  await click(o, '[data-tab=community]:visible');
  await click(o, '[data-read]');
  await click(o, '[name=privacyChecked]');
  await click(o, '[name=topicsChecked]');
  await shot(o, 'preview');
  await click(o, '[data-decision=approve]');
  await o.waitForSelector('[data-read]', { state: 'detached', timeout: 12000 });
  console.log('approved');
  await p.reload();
  await p.waitForSelector('[data-member-withdraw]');
  await click(p, '[data-member-withdraw]');
  await p.waitForSelector('[data-member-withdraw]', { state: 'detached' });
  await fill(p, '[data-form=member-unlock]', { phrase: phrase2 });
  await click(p, '[data-form=member-unlock] button');
  await p.waitForSelector('[data-form=local-profile]');
  assert.equal(await p.inputValue('[data-form=local-profile] [name=city]'), 'Franca');
  assert.ok((await p.innerText('[data-record="antiga"]')).includes(archived));
  assert.equal(await p.locator('[data-record="retirado"]').count(), 0);
  await click(p, '[data-member-action=logout]');
  await p.waitForSelector(reg);
  assert.equal(await p.locator('[data-record="antiga"]').count(), 0);
  assert.equal(await p.isVisible('[data-accept-terms]'), false);
  const recover = '[data-form=member-recover]';
  const fresh = secret() + 'aA1!';
  await click(p, 'details:has([data-form=member-recover]) summary');
  await fill(p, recover, { username: 'professor', email: 'professor@example.org' });
  await click(p, recover + ' [data-mail]');
  await p.waitForSelector(recover + ' [data-mail-status]:has-text("10 minutos")');
  await fill(p, recover, { mailCode: delivered, password: fresh });
  await click(p, recover + ' button.primary');
  await p.waitForSelector(recover, { state: 'hidden' });
  await fill(p, '[data-form=member-login]', { username: 'professor', password: fresh });
  await click(p, '[data-form=member-login] button');
  await p.waitForSelector('[data-form=member-unlock]');
  await fill(p, '[data-form=member-unlock]', { phrase: phrase2 });
  await click(p, '[data-form=member-unlock] button');
  await p.waitForSelector('[data-form=local-profile]');
  assert.equal(await p.inputValue('[data-form=local-profile] [name=city]'), 'Franca');
  console.log('mail reset, login and vault OK');
  await click(p, '[data-member-action=logout]');
  await p.waitForSelector(reg);
  await enterRegistration('outra-conta', secret() + 'aA1!');
  await click(p, reg + ' [name=terms]');
  await click(p, reg + ' button.primary');
  await p.waitForSelector('[data-form=member-unlock]');
  await fill(p, '[data-form=member-unlock]', { phrase: secret() });
  await click(p, '[data-form=member-unlock] button');
  await p.waitForSelector('[data-form=local-profile]');
  assert.equal(await p.inputValue('[data-form=local-profile] [name=city]'), '');
  assert.equal(await p.locator('[data-record="antiga"]').count(), 0);
  assert.equal((await p.innerText('body')).includes(archived), false);
  console.log('smoke OK, private migration and account switch OK');
} catch (e) {
  console.error('Falha na interface', e.name, e.message.split('\n')[0]);
  process.exitCode = 1;
} finally {
  await browser.close();
  a.close();
  b.close();
  db.close();
}
