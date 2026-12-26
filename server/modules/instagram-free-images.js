// Verified CC0 photographs only. No AI calls, API keys or visitor-provided URLs.
import { createHash } from 'node:crypto';
import { portalBase } from '../../shared/portal-url.js';
import { mkdir, readFile, writeFile, access, readdir, stat } from 'node:fs/promises';
import { resolve } from 'node:path';
import sharp from 'sharp';
sharp.concurrency(1);
sharp.cache(false);
const clean = (v) =>
  String(v || '')
    .replace(/<[^>]*>/g, '')
    .replace(/&[^;]+;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 160);
export function imageTheme(record) {
  const text = `${record.title} ${(record.tags || []).join(' ')}`;
  return /tecnolog|digital|informát|computador/i.test(text)
    ? 'computer keyboard'
    : /escrita|alfabetiza|infantil/i.test(text)
      ? 'colored pencils'
      : 'books';
}
export function commonsCandidate(page, theme) {
  const image = page.imageinfo?.[0],
    meta = image?.extmetadata || {};
  if (
    !image ||
    !/^image\/(jpeg|png|webp)$/.test(image.mime || '') ||
    image.width < 700 ||
    image.height < 500
  )
    return null;
  const title = String(page.title || '');
  const keyword = {
    books: /books/i,
    'colored pencils': /pencils/i,
    'computer keyboard': /keyboard/i,
    bookshelf: /bookshel(f|ves)/i,
    'library shelves': /librar(y|ies)|shelves/i,
    'school supplies': /school supplies|school stationery/i,
    notebooks: /notebooks/i,
    chalkboard: /chalkboard|blackboard/i,
  }[theme];
  if (!keyword) return null;
  if (
    !keyword.test(title) ||
    /soldier|portrait|people|persons?|woman|women|child|pupil|student|teacher|portrait|nude|poster|cover|painting|drawing|advert|MET DP/i.test(
      title,
    )
  )
    return null;
  if (
    meta.LicenseShortName?.value !== 'CC0' ||
    !/^https?:\/\/creativecommons\.org\/publicdomain\/zero\/1\.0\//.test(
      meta.LicenseUrl?.value || '',
    )
  )
    return null;
  try {
    const url = new URL(
        image.url && image.size < 4000000 ? image.url : image.thumburl || image.url,
      ),
      source = new URL(image.descriptionurl);
    if (
      url.protocol !== 'https:' ||
      !['upload.wikimedia.org', 'thumb.wikimedia.org'].includes(url.hostname) ||
      url.port ||
      url.username ||
      url.password
    )
      return null;
    if (
      source.origin !== 'https://commons.wikimedia.org' ||
      !source.pathname.startsWith('/wiki/File:') ||
      source.username ||
      source.password
    )
      return null;
    url.search = '';
    return {
      url: url.href,
      sourceUrl: source.href,
      title: clean(title.replace(/^File:/, '')),
      author: clean(meta.Artist?.value) || 'Autor identificado na fonte',
      license: 'CC0 1.0',
      licenseUrl: 'https://creativecommons.org/publicdomain/zero/1.0/',
      illustrative: true,
    };
  } catch {
    return null;
  }
}
async function boundedFetch(fetcher, url, max) {
  const response = await fetcher(url, {
    redirect: 'error',
    signal: AbortSignal.timeout(8000),
    headers: {
      'User-Agent': `VozDoProfessor/6 (${portalBase(process.env.PUBLIC_ORIGIN, process.env.BASE_PATH)})`,
    },
  });
  if (!response.ok || Number(response.headers.get('content-length')) > max)
    throw new Error('Fonte indisponível ou muito grande.');
  const parts = [];
  let size = 0;
  for await (const chunk of response.body) {
    size += chunk.length;
    if (size > max) throw new Error('Imagem excedeu limite.');
    parts.push(chunk);
  }
  return Buffer.concat(parts);
}
export function createFreeImageSource({
  directory = resolve(process.env.INSTAGRAM_MEDIA_PATH || 'data/instagram', 'sources'),
  fetcher = fetch,
  clock = Date.now,
} = {}) {
  const lookup = async (record, theme, exclude) => {
    if (record.image) return null;
    const key = theme.replace(/ /g, '-');
    const cache = resolve(directory, `${key}.json`);
    let saved = {};
    try {
      saved = JSON.parse(await readFile(cache, 'utf8'));
    } catch {}
    const images = (saved.images || (saved.image ? [saved.image] : [])).filter(
      (image) => /^[a-f0-9]{64}\.jpg$/.test(image.file || '') && image.license === 'CC0 1.0',
    );
    for (const image of images) {
      if (exclude.has(image.file) || exclude.has(image.sourceUrl)) continue;
      try {
        await access(resolve(directory, image.file));
        return image;
      } catch {}
    }
    await mkdir(directory, { recursive: true, mode: 0o700 });
    let candidates = saved.candidates || [],
      selected = null;
    try {
      if (!(saved.expires > clock()) || !Array.isArray(saved.candidates)) {
        const url = new URL('https://commons.wikimedia.org/w/api.php');
        url.search = new URLSearchParams({
          action: 'query',
          generator: 'search',
          gsrsearch: `${theme} filetype:bitmap incategory:CC-Zero`,
          gsrnamespace: '6',
          gsrlimit: '40',
          prop: 'imageinfo',
          iiprop: 'url|extmetadata|mime|size',
          iiurlwidth: '1080',
          format: 'json',
        });
        const data = JSON.parse((await boundedFetch(fetcher, url.href, 1500000)).toString());
        if (data.error) throw new Error('Pesquisa temporariamente indisponível');
        candidates = Object.values(data.query?.pages || {})
          .slice(0, 40)
          .map((page) => commonsCandidate(page, theme))
          .filter(Boolean);
        saved.expires = clock() + (candidates.length ? 7 * 86400000 : 6 * 3600000);
      }
      let attempts = 0;
      const stored = (await readdir(directory)).filter((name) => name.endsWith('.jpg'));
      const count = stored.length;
      const bytes = (
        await Promise.all(stored.map((name) => stat(resolve(directory, name)).then((s) => s.size)))
      ).reduce((a, b) => a + b, 0);
      for (const candidate of [...candidates]) {
        if (
          count >= 200 ||
          bytes >= 40000000 ||
          exclude.has(candidate.sourceUrl) ||
          images.some((image) => image.sourceUrl === candidate.sourceUrl)
        )
          continue;
        if (++attempts > 3) break;
        // Move failed candidates to the end without retrying in this iteration.
        saved.next = candidates.indexOf(candidate) + 1;
        try {
          const buffer = await boundedFetch(fetcher, candidate.url, 4000000);
          const jpeg = await sharp(buffer, { limitInputPixels: 16000000 })
            .rotate()
            .resize({ width: 1080, height: 1400, fit: 'inside', withoutEnlargement: true })
            .jpeg({ quality: 82 })
            .toBuffer();
          if (bytes + jpeg.length > 40000000) continue;
          const file = createHash('sha256').update(jpeg).digest('hex') + '.jpg';
          // Distinct Commons entries can still contain the exact same photograph.
          if (exclude.has(file)) continue;
          await writeFile(resolve(directory, file), jpeg, { mode: 0o600 });
          const { url: downloadUrl, ...metadata } = candidate;
          selected = { ...metadata, file, fetchedAt: new Date(clock()).toISOString() };
          images.push(selected);
          break;
        } catch {
          /* Try at most three verified downloads. */
        }
      }
    } catch {
      saved.expires = clock() + 15 * 60000;
    }
    if (saved.next) candidates.push(...candidates.splice(0, saved.next));
    if (!selected && saved.expires > clock() + 86400000) saved.expires = clock() + 3600000;
    await writeFile(cache, JSON.stringify({ expires: saved.expires, images, candidates }), {
      mode: 0o600,
    });
    return selected;
  };
  return async (record, { exclude = new Set(), alternatives = false } = {}) => {
    if (record.image) return null;
    const first = await lookup(record, imageTheme(record), exclude);
    if (first || !alternatives) return first;
    const themes = [
      'bookshelf',
      'school supplies',
      'chalkboard',
      'notebooks',
      'library shelves',
      'colored pencils',
    ];
    const i =
      parseInt(
        createHash('sha256')
          .update(String(record.id || record.title) + Math.floor(clock() / 3600000))
          .digest('hex')
          .slice(0, 6),
        16,
      ) % themes.length;
    for (const theme of new Set([themes[i], themes[(i + 1) % themes.length]])) {
      if (theme === imageTheme(record)) continue;
      const image = await lookup(record, theme, exclude);
      if (image) return image;
    }
    return null;
  };
}
