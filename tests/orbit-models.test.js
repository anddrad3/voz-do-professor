import test from 'node:test';
import assert from 'node:assert/strict';
import data from '../src/modules/orbits-data.json' with { type: 'json' };
import { drawSolid, menuModels, orbitSpeed } from '../src/modules/orbit-models.js';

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

test('balança e olho completam 360° com perspectiva e permanecem inteiros durante a interação', () => {
  for (const name of ['direitos', 'transparencia']) {
    const points = models[name];
    const eye = name === 'transparencia';
    let left, right;
    const ctx = {
      fillRect(x, y, w, h) {
        assert.ok(x >= 0 && y >= 0 && x + w <= 100 && y + h <= 100, name);
        left = Math.min(left, x);
        right = Math.max(right, x + w);
      },
    };
    const widths = [];
    for (let deg = 0; deg <= 360; deg += 5) {
      const time = (2 * Math.PI + (deg * Math.PI) / 180 - (eye ? 0.88 : 0)) / orbitSpeed;
      left = Infinity;
      right = -Infinity;
      drawSolid(ctx, points, time, 0, eye);
      widths.push(right - left);
      drawSolid(ctx, points, time, 1, eye);
    }
    assert.ok(widths[0] > 80 && widths[36] > 80);
    for (const w of [widths[18], widths[54]]) assert.ok(w > 35 && w < 65);
    assert.ok(Math.abs(widths[0] - widths[72]) < 1e-8);
    const trace = [];
    const marker = {
      fillRect(x, y, w) {
        trace.push(x + w / 2);
      },
    };
    for (let quarter = 0; quarter <= 4; quarter++)
      drawSolid(
        marker,
        [[10, 0, 0, 2]],
        (2 * Math.PI + (quarter * Math.PI) / 2 - (eye ? 0.88 : 0)) / orbitSpeed,
        0,
        eye,
      );
    assert.deepEqual(trace.map(Math.round), [60, 50, 40, 50, 60]);
  }
});

test('a interação dispersa os pontos da balança e do olho sem alterar o modelo em repouso', () => {
  for (const name of ['direitos', 'transparencia']) {
    function sample(t, hover) {
      const pixels = [];
      drawSolid(
        {
          fillRect(x, y, w) {
            pixels.push([x + w / 2, y + w / 2, w]);
          },
        },
        models[name],
        t,
        hover,
        name === 'transparencia',
      );
      return pixels;
    }
    const idle = sample(950, 0),
      active = sample(950, 1);
    assert.equal(idle.length, active.length);
    const dispersed = idle.filter(
      ([x, y], i) => Math.hypot(x - active[i][0], y - active[i][1]) > 3,
    );
    assert.ok(dispersed.length > idle.length / 2, name);
    assert.deepEqual(sample(950, 0), idle);
    assert.deepEqual(sample(0, 1), sample(0, 0));
  }
});
