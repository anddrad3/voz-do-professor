import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dockMode } from '../src/modules/dock-layout.js';

test('Navegação no celular e conversa no desktop independem da rolagem', () => {
  for (const direction of ['up', 'down']) {
    for (const mobile of [true, false]) {
      for (const menu of [true, false]) {
        for (const hints of [true, false]) {
          const state = { mobile, menu, hints, direction };
          assert.equal(dockMode(state), mobile && menu ? 'menu' : hints ? 'expanded' : 'compact');
          assert.equal(dockMode({ ...state, profile: true }), 'blocked');
        }
      }
    }
  }
});
