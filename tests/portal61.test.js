import test from 'node:test';
import assert from 'node:assert/strict';
import { card } from '../src/ui.js';
import { state } from '../src/api.js';
import { refreshMember, lockMember, acceptMemberSession } from '../src/modules/member-client.js';

test('uma leitura antiga de sessão anônima não desfaz o login', async (t) => {
  const pending = Promise.withResolvers();
  const request = t.mock.method(globalThis, 'fetch', () => pending.promise);
  // O módulo foi importado sem DOM. Somente o encerramento dispara eventos.
  const original = globalThis.window;
  globalThis.window = new EventTarget();
  try {
    const before = refreshMember(),
      duplicate = refreshMember();
    assert.equal(request.mock.calls.length, 1);
    acceptMemberSession({ user: { id: 'local' }, idleDeadline: Date.now() + 5000 });
    pending.resolve(Response.json({ user: null }));
    for (const result of await Promise.all([before, duplicate]))
      assert.equal(result.user.id, 'local');
    assert.equal(state.memberUser.id, 'local');
  } finally {
    lockMember();
    if (original === undefined) delete globalThis.window;
    else globalThis.window = original;
  }
});
test('lista mantém ações e atribuição, sem aceitar URL de foto externa', () => {
  const ctx = { favorites: new Set(), view: 'list', config: { features: {} } };
  const item = {
    kind: 'content',
    type: 'Notícia',
    title: 'Escolas & professores',
    id: 'report',
    image: 'a'.repeat(40) + '.jpg',
    imageCredit: 'Foto de referência',
    sourceName: 'Fonte',
  };
  const html = card(item, ctx);
  assert.match(html, /feed-row/);
  assert.match(html, /Foto de referência/);
  assert.match(html, /Escolas &amp; professores/);
  for (const action of ['favorite', 'citation', 'audio'])
    assert.ok(html.includes('data-action="' + action + '"'));
  assert.doesNotMatch(card({ ...item, image: 'https://example.org/test.jpg' }, ctx), /<img/);
  assert.doesNotMatch(card({ ...item, imageCredit: '' }, ctx), /<img/);
  assert.doesNotMatch(card(item, { ...ctx, view: 'grid' }), /feed-row/);
});
