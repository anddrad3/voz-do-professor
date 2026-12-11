import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';
import {
  commonsCandidate,
  createFreeImageSource,
} from '../server/modules/instagram-free-images.js';
import { subtitle, renderPost } from '../server/modules/instagram-image.js';
const page = () => ({
  title: 'File:Many Books.jpg',
  imageinfo: [
    {
      mime: 'image/jpeg',
      width: 1800,
      height: 2400,
      thumburl: 'https://thumb.wikimedia.org/wikipedia/commons/a/books.jpg',
      descriptionurl: 'https://commons.wikimedia.org/wiki/File:Many_Books.jpg',
      extmetadata: {
        LicenseShortName: { value: 'CC0' },
        LicenseUrl: { value: 'https://creativecommons.org/publicdomain/zero/1.0/' },
        Artist: { value: '<a>Author</a>' },
      },
    },
  ],
});
test('Commons: explicit CC0, valid host and thematic matching required', () => {
  assert.equal(commonsCandidate(page(), 'books').author, 'Author');
  for (const mutation of [
    (p) => (p.imageinfo[0].extmetadata.LicenseShortName.value = 'CC BY-SA'),
    (p) => (p.imageinfo[0].thumburl = 'http://thumb.wikimedia.org/x'),
    (p) => (p.imageinfo[0].thumburl = 'https://thumb.wikimedia.org.evil.test/x'),
    (p) => (p.imageinfo[0].thumburl = 'https://u:p@upload.wikimedia.org/x'),
    (p) => (p.imageinfo[0].descriptionurl = 'https://evil.test/x'),
    (p) => (p.title = 'File:Soldiers with books.jpg'),
  ]) {
    const p = page();
    mutation(p);
    assert.equal(commonsCandidate(p, 'books'), null);
  }
});
test('Fallback caches license and image; original takes priority; unavailable source returns null', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'voz-cc0-'));
  let calls = 0;
  const photo = await sharp({
    create: { width: 900, height: 700, channels: 3, background: '#1255ee' },
  })
    .jpeg()
    .toBuffer();
  const fetcher = async (url, options) => {
    calls++;
    assert.equal(options.redirect, 'error');
    return new Response(
      url.includes('/w/api.php') ? JSON.stringify({ query: { pages: { 1: page() } } }) : photo,
    );
  };
  try {
    const source = createFreeImageSource({ directory, fetcher });
    assert.equal(await source({ image: 'original.jpg' }), null);
    assert.equal(calls, 0);
    const first = await source({ title: 'Educação' });
    assert.equal(first.license, 'CC0 1.0');
    assert.equal(
      (await sharp(await readFile(join(directory, first.file))).metadata()).format,
      'jpeg',
    );
    assert.deepEqual(await source({ title: 'Escolas' }), first);
    assert.equal(calls, 2);
    assert.equal(
      await source({ title: 'Escolas' }, { exclude: new Set([first.file, first.sourceUrl]) }),
      null,
    );
    assert.equal(calls, 2, 'excluded cache does not redownload the same photograph');
    assert.equal(
      await createFreeImageSource({
        directory,
        fetcher: async () => {
          throw Error('offline');
        },
      })({ title: 'Tecnologia digital' }),
      null,
    );
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});
test('Subtitles never slice sentences and legacy photo layouts now render full-bleed without clipping', async () => {
  assert.equal(
    subtitle({ summary: 'A pesquisa reuniu 1.5 milhões de inscrições. Outra frase.' }),
    'A pesquisa reuniu 1.5 milhões de inscrições.',
  );
  const directory = await mkdtemp(join(tmpdir(), 'voz-layout-'));
  try {
    const photo = join(directory, 'photo.jpg');
    await sharp({ create: { width: 1200, height: 1600, channels: 3, background: '#1255ee' } })
      .jpeg()
      .toFile(photo);
    const record = {
      title: 'A educação e a valorização docente fortalecem o ensino nas escolas brasileiras',
      summary: 'Esta frase tem uma conclusão completa. Outra informação.',
      type: 'Notícia',
      sourceName: 'Fonte oficial',
      imageCredit: 'Fotógrafo / fonte',
    };
    assert.equal(subtitle(record), 'Esta frase tem uma conclusão completa.');
    assert.doesNotMatch(subtitle({ summary: 'Palavra '.repeat(100) }), /…|\.\.\./);
    assert.match(subtitle({ summary: 'Palavra '.repeat(100) }), /\.$/);
    for (const layout of ['photo-overlay', 'editorial-frame', 'text']) {
      const out = join(directory, layout + '.jpg');
      await renderPost({ ...record, instagramTemplate: layout }, out, {
        photoPath: layout === 'text' ? undefined : photo,
      });
      const m = await sharp(out).metadata();
      assert.equal(m.width, 1080);
      assert.equal(m.height, 1350);
      if (layout !== 'text') {
        const px = await sharp(out)
          .extract({ left: 10, top: 350, width: 1, height: 1 })
          .raw()
          .toBuffer();
        assert.ok(px[2] > px[0] + 50);
      }
    }
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});
