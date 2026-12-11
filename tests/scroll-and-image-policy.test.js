import test from 'node:test';
import assert from 'node:assert/strict';
import { scrollTiming } from '../src/modules/visual-effects/scroll-speed.js';
import { openDatabase } from '../server/db.js';
import { CursorSwarm } from '../src/modules/visual-effects/cursor-swarm.js';
import {
  recentImageKeys,
  refreshUnsentImagePolicy,
} from '../server/modules/instagram-image-policy.js';

test('a queued task below the mobile navbar is retired without leaving cursors or HUD busy', () => {
  const original = {
    document: globalThis.document,
    innerHeight: globalThis.innerHeight,
    innerWidth: globalThis.innerWidth,
  };
  try {
    globalThis.document = { hidden: false };
    globalThis.innerHeight = 740;
    globalThis.innerWidth = 320;
    const task = { status: 'queued', box: { x: 0, y: 700, w: 100, h: 20 }, queuedAt: 0 };
    const swarm = Object.create(CursorSwarm.prototype);
    Object.assign(swarm, {
      state: 'running',
      options: { idle: 'hide' },
      tasks: new Map([[{}, task]]),
      agents: [
        {
          name: 'test',
          task: null,
          x: 0,
          y: 0,
          el: { style: { opacity: '1' }, classList: { add() {} } },
        },
      ],
      overlay: { style: { setProperty() {} } },
      positionsDirty: false,
      viewportBottom: 678,
      totalDone: 0,
      doneSent: true,
      reduced: () => false,
      emit() {},
      paintScroll() {},
      finish(t) {
        t.status = 'done';
        this.totalDone++;
      },
    });
    swarm.tick(100);
    assert.equal(task.status, 'done');
    assert.equal(swarm.state, 'idle');
    assert.equal(swarm.agents[0].el.style.opacity, '0');
  } finally {
    for (const [key, value] of Object.entries(original)) {
      if (value === undefined) delete globalThis[key];
      else globalThis[key] = value;
    }
  }
});

test('scroll speed shortens active and queued deadlines without speeding normal reading', () => {
  assert.equal(scrollTiming(0, 0).speed, 1);
  assert.equal(scrollTiming(0, 0).deadline, 900);
  assert.equal(scrollTiming(3, 100).speed, 4);
  assert.equal(scrollTiming(3, 100).deadline, 250);
});

test('image cooldown covers 60 posts OR 30 days and reserves ambiguous deliveries', () => {
  const db = openDatabase(':memory:');
  try {
    const insert = db.prepare(
      `INSERT INTO instagram_queue(id,record_id,source_key,publication_seq,payload,status,asset,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?)`,
    );
    for (let i = 0; i < 65; i++)
      insert.run(
        String(i),
        String(i),
        String(i),
        i,
        JSON.stringify({ image: `photo-${i}.jpg` }),
        i === 1 ? 'uncertain' : 'published',
        `asset-${i}.jpg`,
        '2026-01-01',
        i === 2 ? '2026-12-01' : '2026-01-01',
      );
    const keys = recentImageKeys(db, { id: 'next' }, Date.parse('2026-12-04'));
    assert.equal(keys.has('photo-0.jpg'), false);
    assert.equal(keys.has('photo-1.jpg'), true);
    assert.equal(keys.has('photo-2.jpg'), true);
    assert.equal(keys.has('photo-3.jpg'), false);
    assert.equal(keys.has('photo-5.jpg'), true);
    assert.equal(keys.has('photo-64.jpg'), true);
  } finally {
    db.close();
  }
});

test('only never-attempted local previews are rebuilt; published and uncertain states stay intact', () => {
  const db = openDatabase(':memory:');
  try {
    const insert = db.prepare(
      `INSERT INTO instagram_queue(id,record_id,source_key,publication_seq,payload,status,asset,attempts,container_id,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)`,
    );
    for (const [id, status, attempts, container] of [
      ['safe', 'scheduled', 0, null],
      ['sent', 'published', 1, 'meta'],
      ['maybe', 'uncertain', 0, null],
      ['container', 'scheduled', 0, 'meta'],
      ['retry', 'scheduled', 1, null],
    ])
      insert.run(
        id,
        id,
        id,
        1,
        JSON.stringify({ instagramTemplate: 'editorial-frame', title: 'Title' }),
        status,
        'old.jpg',
        attempts,
        container,
        '2026-01-01',
        '2026-01-01',
      );
    refreshUnsentImagePolicy(db);
    for (const row of db.prepare('SELECT * FROM instagram_queue').all()) {
      assert.equal(row.asset, row.id === 'safe' ? null : 'old.jpg');
      assert.equal(JSON.parse(row.payload).title, 'Title');
    }
  } finally {
    db.close();
  }
});
