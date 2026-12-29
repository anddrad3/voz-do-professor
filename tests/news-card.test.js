import test from 'node:test';
import assert from 'node:assert/strict';
import { card, recordCards, recordImage, viewCounter } from '../src/ui.js';
import { publicViewLabel } from '../src/modules/public-views.js';

const news = {
  id: 'doc-1',
  kind: 'content',
  type: 'Notícia',
  title: 'Educação & cultura',
  sourceDate: '2026-09-12',
  sourceName: 'Jornal <local>',
  body: 'Primeiro parágrafo.',
  tags: ['Educação', 'Educação', 'São Paulo'],
  aiGenerated: true,
  image: 'b'.repeat(40) + '.jpg',
  imageCredit: 'Crédito da imagem',
};
const ctx = { view: 'grid', favorites: new Set(), config: { features: {} } };
for (const view of ['list', 'grid']) {
  test('Cards em ' + view + ' preservam a atribuição, a ordem de leitura e as ações', () => {
    const html = card({ ...news, views: 9 }, { ...ctx, view });
    let previous = -1;
    for (const bit of [
      '<figure',
      'Crédito da imagem',
      'Jornal &lt;local&gt;',
      '12/09/2026',
      '<h3',
      'Educação &amp; cultura',
      'Primeiro parágrafo.',
      '>Ler mais',
      '<footer',
      'news-tags',
      'data-action="audio"',
      'data-action="favorite"',
      'data-action="citation"',
    ]) {
      const offset = html.indexOf(bit, previous + 1);
      assert.ok(offset > previous, bit);
      previous = offset;
    }
    assert.match(html, /aria-label="Resumo gerado por IA a partir da fonte"/);
    assert.match(html, /href="#\/detalhe\/doc-1"/);
    assert.doesNotMatch(html, /No site|Fonte:|Resumo por IA|\d+ visualizações/);
    assert.equal(html.includes('news-type'), view === 'list');
    assert.match(html, /data-action="speed"/);
    assert.equal(html.match(/>Educação</g).length, 1);
    const manual = card(
      { ...news, aiGenerated: false, views: 10 },
      { ...ctx, view, config: { features: { audio: false, favorites: false } } },
    );
    assert.match(manual, /10 visualizações/);
    assert.doesNotMatch(manual, /news-ai|data-action="audio"|data-action="favorite"/);
  });
  test('Tipos em ' + view + ' identificam a lista e distinguem as grades mistas', () => {
    const law = { ...news, type: 'Legislação', id: 'law' };
    for (const r of [news, law])
      assert.equal(
        (recordCards([r, { ...r, id: 'other' }], { ...ctx, view }).match(/news-type/g) || [])
          .length,
        view === 'list' ? 2 : 0,
      );
    const mixed = recordCards([news, law], { ...ctx, view });
    assert.match(mixed, /news-type">Notícia</);
    assert.match(mixed, /news-type">Legislação</);
  });
}
test('O limite público não modifica dados nem oculta as métricas privadas', () => {
  for (const n of [undefined, null, -1, 0, 1, 9, NaN, 10.5]) assert.equal(publicViewLabel(n), '');
  assert.equal(publicViewLabel(1200), '1.200 visualizações');
  const r = { ...news, views: 2 };
  assert.doesNotMatch(recordImage(r), /2 visualizações/);
  assert.match(recordImage(r, { privateMedia: true }), /2 visualizações/);
  assert.match(viewCounter(r), /data-view-count="doc-1" hidden/);
  assert.equal(r.views, 2);
});
