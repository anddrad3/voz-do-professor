import test from 'node:test';
import assert from 'node:assert/strict';
import { filterInstagramPosts, isInstagramReel } from '../shared/instagram-presentation.js';
import { createLiquidSurface } from '../src/modules/visual-effects/liquid-surface.js';

test('Instagram media filters preserve official ordering and recognize local Reels without changing jobs', () => {
  const posts = [
    { id: '1', media_type: 'IMAGE' },
    { id: '2', media_type: 'VIDEO' },
    { id: '3', media_type: 'CAROUSEL_ALBUM' },
    { id: '4', job: { asset: 'video.mp4' } },
    { id: '5', media_product_type: 'REELS' },
  ];
  const before = structuredClone(posts);
  assert.deepEqual(
    filterInstagramPosts(posts, 'images').map((p) => p.id),
    ['1', '3'],
  );
  assert.deepEqual(
    filterInstagramPosts(posts, 'reels').map((p) => p.id),
    ['2', '4', '5'],
  );
  assert.equal(filterInstagramPosts(posts, 'published'), posts);
  assert.equal(isInstagramReel({ queued: true, asset: 'queued.mp4' }), true);
  assert.equal(isInstagramReel({ queued: true, asset: 'still.jpg' }), false);
  assert.deepEqual(posts, before);
});
test('Liquid reveal leaves the original DOM untouched when WebGL or the image is unavailable', () => {
  const saved = globalThis.document;
  let created = 0;
  try {
    globalThis.document = {
      createElement() {
        created++;
        return {
          getContext() {
            return null;
          },
        };
      },
    };
    assert.equal(createLiquidSurface({ querySelector: () => ({ complete: false }) }), null);
    assert.equal(created, 0);
    assert.equal(
      createLiquidSurface({ querySelector: () => ({ complete: true, naturalWidth: 200 }) }),
      null,
    );
    assert.equal(created, 1);
  } finally {
    if (saved === undefined) delete globalThis.document;
    else globalThis.document = saved;
  }
});
