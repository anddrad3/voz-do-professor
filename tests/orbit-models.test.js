import test from 'node:test';
import assert from 'node:assert/strict';
import data from '../src/modules/orbits-data.json' with { type: 'json' };
import { menuModels } from '../src/modules/orbit-models.js';

const models = menuModels(data);

test('cada aba possui uma nuvem própria e o microfone continua em pé na Voz do Professor', () => {
  assert.deepEqual(Object.keys(models), [
    'direitos',
    'trabalhos',
    'voz',
    'estatisticas',
    'transparencia',
  ]);
  assert.equal(new Set(Object.values(models)).size, 5);
  assert.equal(models.voz.length, Math.ceil(data.hand.length / 15));
  for (const [i, [, y]] of models.voz.entries()) {
    const source = data.hand[15 * i + 1];
    if (source < -480) assert.ok(y > 30);
    if (source > 400) assert.ok(y < -30);
  }
});

test('partículas finitas e dentro do canvas em qualquer giro, inclusive durante o toque', () => {
  for (const [name, points] of Object.entries(models)) {
    if (name === 'estatisticas') assert.equal(points.length, 22);
    else assert.ok(points.length > 100);
    for (const [x, y, z, size] of points) {
      const radius = Math.hypot(x, z);
      if (name === 'trabalhos' || name === 'estatisticas') {
        assert.ok(Math.abs(Math.hypot(x, y, z) - 40) < 1e-9);
        assert.equal(size, name === 'estatisticas' ? 7 : 1.6);
        continue;
      }
      const pitch = name === 'voz' ? 0 : 0.23;
      assert.ok(size > 0 && radius + size / 2 <= 50, name);
      assert.ok(Math.abs(y) + pitch * radius + size / 2 <= 50, name);
    }
  }
});
