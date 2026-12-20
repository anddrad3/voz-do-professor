import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dockMode } from '../src/modules/dock-layout.js';

test('A barra de IA retorna ao topo expandida e reduz conforme a direção e a tela', () => {
  for (const mobile of [true, false]) {
    for (const direction of ['up', 'down']) {
      assert.equal(dockMode({ top: true, direction }, mobile), 'expanded');
    }
    assert.equal(dockMode({ top: false, direction: 'down' }, mobile), mobile ? 'mini' : 'compact');
    assert.equal(
      dockMode({ top: false, direction: 'up' }, mobile),
      mobile ? 'compact' : 'expanded',
    );
  }
});

test('Login e perfil mantêm a IA minimizada mesmo ao voltar ao topo e no desktop', () => {
  for (const mobile of [true, false]) {
    for (const top of [true, false]) {
      for (const direction of ['up', 'down']) {
        assert.equal(dockMode({ top, direction }, mobile, true), 'mini');
      }
    }
  }
});
