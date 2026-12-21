import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dockMode } from '../src/modules/dock-layout.js';

test('Menu e conversa independem da largura e da direção da rolagem', () => {
  for (const direction of ['up', 'down']) {
    for (const hasRail of [true, false]) {
      for (const menu of [true, false]) {
        for (const hints of [true, false]) {
          const state = { hasRail, menu, hints, direction };
          assert.equal(dockMode(state), hasRail && menu ? 'menu' : hints ? 'expanded' : 'compact');
          assert.equal(dockMode({ ...state, profile: true }), 'blocked');
        }
      }
    }
  }
});
