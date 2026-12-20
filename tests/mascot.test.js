import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import { openDatabase } from '../server/db.js';
import { createApp } from '../server/app.js';

test('Desenho original do Bigode e isolamento da página de animações', async () => {
  const db = openDatabase(':memory:');
  const server = createApp(db).listen(0, '127.0.0.1');
  try {
    await once(server, 'listening');
    const url = 'http://127.0.0.1:' + server.address().port;
    const page = await fetch(url + '/mascote.html?ui=0&bg=transparent');
    assert.equal(page.status, 200);
    assert.equal(page.headers.get('x-frame-options'), 'SAMEORIGIN');
    assert.match(page.headers.get('content-security-policy'), /frame-ancestors 'self'/);
    const html = await page.text();
    const drawing = html.match(/<script type="application\/json" id="grids">[\s\S]*?<\/script>/g);
    assert.equal(drawing.length, 1);
    assert.equal(
      createHash('sha256').update(drawing[0]).digest('hex'),
      '83164757a50a0eaa7ec66205962b734146470d893c19f5209ff7c492ae2703f6',
    );
    assert.doesNotMatch(html, /(?:src|href)="https?:\/\//);
    const portal = await fetch(url + '/');
    assert.match(portal.headers.get('content-security-policy'), /frame-ancestors 'none'/);
  } finally {
    server.close();
    db.close();
  }
});
