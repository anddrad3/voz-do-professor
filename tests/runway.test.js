import { test } from 'node:test';
import assert from 'node:assert/strict';
import { throwVelocity, reboundSpeed, walkStep, RETURN_DELAY } from '../src/modules/runway.js';

test('Velocidade e altura do arremesso acompanham a mão e têm um limite', () => {
  const launch = (distance) =>
    throwVelocity(
      [
        [0, 0, 100],
        [80, distance, 100 - distance],
      ],
      80,
      50,
    );
  const slow = launch(12),
    fast = launch(85),
    extreme = launch(2000);
  assert.ok(fast.vx > slow.vx && fast.vy > slow.vy);
  assert.ok(reboundSpeed(fast.vy) > reboundSpeed(slow.vy));
  assert.ok(Math.hypot(extreme.vx, extreme.vy) <= 32.001);
  const side = throwVelocity(
    [
      [0, 120, 100],
      [60, 30, 100],
    ],
    60,
    50,
  );
  assert.ok(side.vx < 0 && side.vy > 0);
  const down = throwVelocity(
    [
      [0, 120, 100],
      [60, 120, 200],
    ],
    60,
    50,
  );
  assert.ok(down.vy < 0);
});
test('Soltar parado não arremessa e os quiques se dissipam', () => {
  for (const points of [
    [],
    [[8, 0, 0]],
    [
      [0, 0, 100],
      [60, 80, 0],
    ],
    [
      [160, 0, 0],
      [200, 0, 0],
    ],
  ]) {
    assert.deepEqual(throwVelocity(points, 200, 50), { vx: 0, vy: 0 });
  }
  let v = 32;
  for (let i = 0; i < 12 && v > 0; i++) {
    assert.ok(reboundSpeed(v) < v);
    v = reboundSpeed(v);
  }
  assert.equal(v, 0);
});

test('O Bigode espera quatro segundos, anda a 210 px/s e recalcula a direção para a barra móvel', () => {
  assert.equal(RETURN_DELAY, 4000);
  const step = walkStep({ x: 200, y: 100 }, { x: 20, y: 340 }, 0.1);
  assert.equal(step.dir, -1);
  assert.equal(step.arrived, false);
  assert.ok(Math.abs(Math.hypot(step.x - 200, step.y - 100) - 21) < 1e-8);
  const moved = walkStep(step, { x: 350, y: 810 }, 0.1, step.dir);
  assert.equal(moved.dir, 1);
  const arrived = walkStep(moved, { x: 350, y: 810 }, 5, moved.dir);
  assert.deepEqual(arrived, { x: 350, y: 810, dir: 1, arrived: true });
  assert.deepEqual(walkStep(arrived, arrived, 0), arrived);
});
