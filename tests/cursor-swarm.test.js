import test from 'node:test';
import { CursorSwarm } from '../src/modules/visual-effects/cursor-swarm.js';
import assert from 'node:assert/strict';
import { openDatabase } from '../server/db.js';
import { readingHtml } from '../server/modules/reading-html.js';
import {
  normalizeOptions,
  labelColor,
  paletteColors,
  constructionType,
} from '../src/modules/visual-effects/swarm-options.js';
test('Swarm options bound work, contrast labels and retain explicit construction types', () => {
  assert.equal(normalizeOptions({ cursors: 999, speed: 99 }).cursors, 12);
  assert.equal(normalizeOptions({ preset: 'solo', cursors: 12 }).cursors, 1);
  assert.equal(normalizeOptions({ speed: 99 }).speed, 4);
  assert.equal(labelColor('#ffffff'), '#111111');
  assert.equal(labelColor('#000000'), '#ffffff');
  assert.equal(new Set(paletteColors('mono', ['#b82c36'])).size, 3);
  const el = (tag, value) => ({
    tagName: tag,
    getAttribute: () => value,
    classList: { contains: () => false },
  });
  assert.equal(constructionType(el('P', null)), 'words');
  assert.equal(constructionType(el('H1', null)), 'type');
  assert.equal(constructionType(el('DIV', 'media')), 'media');
  assert.equal(constructionType(el('DIV', 'none')), null);
});
test('Server reading HTML contains published content without JS, escapes markup and excludes drafts', () => {
  const db = openDatabase(':memory:');
  try {
    const insert = (id, status) =>
      db.prepare('INSERT INTO records(id,kind,data,status,updated_at) VALUES(?,?,?,?,?)').run(
        id,
        'content',
        JSON.stringify({
          title: 'Escolas públicas <script>alert(1)</script>',
          body: 'Conteúdo público com referência.',
          type: 'Notícia',
          sourceName: 'Fonte oficial',
          sourceUrl: 'javascript:alert(1)',
          country: 'BR',
        }),
        status,
        new Date().toISOString(),
      );
    insert('public', 'published');
    insert('private', 'draft');
    const page = readingHtml(db);
    assert.match(page.html, /Conteúdo público com referência/);
    assert.match(page.html, /&lt;script&gt;/);
    assert.doesNotMatch(page.html, /<script>|javascript:|leitura\/private/);
    assert.match(page.html, /leitura\/public/);
    assert.equal(readingHtml(db, { id: 'private' }), null);
    assert.equal(readingHtml(db, { id: '../env' }), null);
    const preview = readingHtml(db, { id:'public' }).meta;
    assert.match(preview,/og:title.*&lt;script&gt;/);
    assert.match(preview,/og:description.*Conteúdo público/);
    assert.match(preview,/og:image.*logo.png/);
    assert.match(preview,/vozdoprofessor.com.br\/leitura\/public/);
    db.prepare("UPDATE records SET kind='story' WHERE id='public'").run();
    assert.match(readingHtml(db, { id: 'public' }).html, /Conteúdo público/);
  } finally {
    db.close();
  }
});

test('buildAll does not recurse when reduced motion keeps the effect stopped', () => {
  const swarm = Object.create(CursorSwarm.prototype);
  swarm.state = 'stopped';
  let calls = 0;
  swarm.init = () => {
    calls++;
    return swarm;
  };
  swarm.reduced = () => true;
  assert.equal(swarm.buildAll(), swarm);
  assert.equal(calls, 1);
});

test('reverse scroll rearms completed tasks without changing layout or double-counting', () => {
  const swarm = Object.create(CursorSwarm.prototype);
  swarm.options = { deconstruct: true, conceal: false };
  swarm.totalDone = 1;
  swarm.doneSent = true;
  let hidden = 0,
    events = 0;
  swarm.hide = () => hidden++;
  swarm.emit = () => events++;
  const task = { status: 'done', type: 'frame', el: {} };
  swarm.unbuild(task);
  assert.equal(task.status, 'waiting');
  assert.equal(task.rebuilding, true);
  assert.equal(swarm.totalDone, 0);
  assert.equal(swarm.doneSent, false);
  assert.equal(swarm.conceals(task), true);
  swarm.unbuild(task);
  assert.equal(hidden, 1);
  assert.equal(events, 1);
});
