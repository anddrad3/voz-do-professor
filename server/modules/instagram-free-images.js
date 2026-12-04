// Verified CC0 photographs only. No AI calls, API keys or visitor-provided URLs.
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile, access, readdir } from 'node:fs/promises';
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
  const keyword =
    theme === 'books' ? /books/i : theme === 'colored pencils' ? /pencils/i : /keyboard/i;
  if (
    !keyword.test(title) ||
    /soldier|portrait|people|poster|cover|painting|drawing|advert|MET DP/i.test(title)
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
      'User-Agent': 'VozDoProfessor/3.9 (https://amerindia.alwaysdata.net/voz-do-professor/)',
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
  return async (record) => {
    if (record.image) return null;
    const theme = imageTheme(record),
      key = theme.replace(/ /g, '-'),
      cache = resolve(directory, `${key}.json`);
    try {
      const saved = JSON.parse(await readFile(cache, 'utf8'));
      if (saved.expires > clock()) {
        if (!saved.image) return null;
        if (/^[a-f0-9]{64}\.jpg$/.test(saved.image.file)) {
          await access(resolve(directory, saved.image.file));
          return saved.image;
        }
      }
    } catch {
      /* Missing/invalid private cache. */
    }
    await mkdir(directory, { recursive: true, mode: 0o700 });
    let selected = null;
    try {
      if ((await readdir(directory)).filter((name) => name.endsWith('.jpg')).length >= 40)
        return null;
      const url = new URL('https://commons.wikimedia.org/w/api.php');
      url.search = new URLSearchParams({
        action: 'query',
        generator: 'search',
        gsrsearch: `${theme} filetype:bitmap incategory:CC-Zero`,
        gsrnamespace: '6',
        gsrlimit: '8',
        prop: 'imageinfo',
        iiprop: 'url|extmetadata|mime|size',
        iiurlwidth: '1080',
        format: 'json',
      });
      const data = JSON.parse((await boundedFetch(fetcher, url.href, 512000)).toString());
      let attempts = 0;
      for (const page of Object.values(data.query?.pages || {}).slice(0, 8)) {
        const candidate = commonsCandidate(page, theme);
        if (!candidate) continue;
        if (++attempts > 3) break;
        try {
          const buffer = await boundedFetch(fetcher, candidate.url, 4000000);
          const jpeg = await sharp(buffer, { limitInputPixels: 16000000 })
            .rotate()
            .resize({ width: 1400, height: 1600, fit: 'inside', withoutEnlargement: true })
            .jpeg({ quality: 86 })
            .toBuffer();
          // Immutable source files retain the exact license/credit of queued retries.
          const file = createHash('sha256').update(jpeg).digest('hex') + '.jpg';
          await writeFile(resolve(directory, file), jpeg, { mode: 0o600 });
          const { url: downloadUrl, ...metadata } = candidate;
          selected = { ...metadata, file, fetchedAt: new Date(clock()).toISOString() };
          break;
        } catch {
          /* Try another verified candidate, at most three downloads. */
        }
      }
    } catch {
      /* A failed lookup must not block the centered text fallback. */
    }
    await writeFile(
      cache,
      JSON.stringify({
        expires: clock() + (selected ? 7 * 86400000 : 6 * 3600000),
        image: selected,
      }),
      { mode: 0o600 },
    );
    return selected;
  };
}
