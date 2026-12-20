import { test } from 'node:test';
import assert from 'node:assert/strict';
import { scrollState, onScrollDirection } from '../src/modules/scroll-direction.js';

test('Cabeçalho mantém a direção em oscilações até 7 px e respeita a transição em 80 px', () => {
  const start = { y: 79, top: true, direction: 'down' };
  const down = scrollState(start, 80);
  assert.deepEqual(down, { y: 80, top: false, direction: 'down' });
  assert.equal(scrollState(down, 79).top, true);
  const compact = scrollState(down, 250);
  assert.equal(scrollState(compact, 243), compact);
  const up = scrollState(compact, 242);
  assert.equal(up.direction, 'up');
  assert.equal(scrollState(up, 247), up);
  assert.equal(scrollState(up, 250).direction, 'down');
});
test('Consumidores compartilham uma única leitura passiva por quadro e liberam o listener', (t) => {
  let onScroll,
    frame,
    subscriptions = 0,
    cleaned = false;
  globalThis.window = {
    scrollY: 0,
    innerHeight: 640,
    addEventListener(key, fn, options) {
      assert.equal(key, 'scroll');
      assert.ok(options.passive);
      onScroll = fn;
      subscriptions++;
    },
    removeEventListener(key, fn) {
      assert.equal(fn, onScroll);
      cleaned = true;
    },
    requestAnimationFrame(fn) {
      assert.ok(!frame);
      frame = fn;
      return 1;
    },
    cancelAnimationFrame() {
      frame = null;
    },
  };
  globalThis.document = { documentElement: { scrollHeight: 3200 } };
  t.after(() => {
    delete globalThis.window;
    delete globalThis.document;
  });
  const a = [],
    b = [];
  const off = onScrollDirection((s) => a.push(s)),
    stop = onScrollDirection((s) => b.push(s));
  assert.equal(subscriptions, 1);
  window.scrollY = 60;
  onScroll();
  window.scrollY = 120;
  onScroll();
  frame();
  assert.deepEqual(a, b);
  assert.equal(a.at(-1).y, 120);
  off();
  assert.ok(!cleaned);
  stop();
  assert.ok(cleaned);
});
