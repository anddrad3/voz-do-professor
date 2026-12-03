import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile, readdir, stat, unlink } from 'node:fs/promises';
import { resolve } from 'node:path';
import sharp from 'sharp';
export const profileSnapshot = (db) =>
  JSON.parse(
    db.prepare("SELECT value FROM metadata WHERE key='instagram-profile'").get()?.value ||
      '{"profile":null,"posts":[],"updatedAt":null}',
  );
export function createProfileSync(db, meta, clock = Date.now) {
  let pending,
    next = 0;
  async function refresh() {
    if (pending) return pending;
    if (!meta.configured || !meta.profile || clock() < next) return profileSnapshot(db);
    next = clock() + 15 * 60000;
    pending = (async () => {
      try {
        const profile = await meta.profile(),
          feed = await meta.feed();
        const posts = (feed.data || []).filter((p) => /^\d+$/.test(p.id));
        const data = {
          profile,
          posts,
          hasMore: !!feed.paging?.cursors?.after && !!feed.paging?.next,
          updatedAt: new Date(clock()).toISOString(),
          error: null,
        };
        db.prepare(
          "INSERT INTO metadata VALUES('instagram-profile',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value",
        ).run(JSON.stringify(data));
        return data;
      } catch {
        const old = profileSnapshot(db);
        const data = {
          ...old,
          error:
            'Não foi possível atualizar o perfil oficial. Última leitura preservada; verifique a conexão e as permissões.',
        };
        db.prepare(
          "INSERT INTO metadata VALUES('instagram-profile',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value",
        ).run(JSON.stringify(data));
        return data;
      } finally {
        pending = null;
      }
    })();
    return pending;
  }
  return { refresh, snapshot: () => profileSnapshot(db) };
}
// Only URLs received from Meta and stored in the private snapshot are eligible.
export function instagramCdnUrl(value) {
  try {
    const u = new URL(value);
    return u.protocol === 'https:' &&
      !u.username &&
      !u.password &&
      (!u.port || u.port === '443') &&
      ['cdninstagram.com', 'fbcdn.net'].some((d) => u.hostname.endsWith('.' + d))
      ? u.href
      : null;
  } catch {
    return null;
  }
}
export async function profileImage(db, id, directory, fetcher = fetch) {
  const snapshot = profileSnapshot(db);
  const post = snapshot.posts.find((p) => p.id === id);
  const raw =
    id === 'avatar'
      ? snapshot.profile?.profile_picture_url
      : post?.media_type === 'VIDEO'
        ? post.thumbnail_url
        : post?.media_url;
  const url = instagramCdnUrl(raw);
  if (!url) throw Object.assign(new Error('Imagem oficial indisponível.'), { status: 404 });
  const path = resolve(
    directory,
    'profile-cache',
    createHash('sha256').update(url).digest('hex') + '.jpg',
  );
  try {
    return await readFile(path);
  } catch {}
  const response = await fetcher(url, { redirect: 'error', signal: AbortSignal.timeout(12000) });
  if (!response.ok)
    throw Object.assign(new Error('Imagem temporariamente indisponível.'), { status: 502 });
  const chunks = [];
  let bytes = 0;
  for await (const chunk of response.body) {
    bytes += chunk.length;
    if (bytes > 8 * 1024 * 1024) throw new Error('Imagem excede o limite.');
    chunks.push(chunk);
  }
  const image = await sharp(Buffer.concat(chunks), { limitInputPixels: 16000000 })
    .rotate()
    .resize({ width: 1080, withoutEnlargement: true })
    .jpeg({ quality: 86 })
    .toBuffer();
  await mkdir(resolve(directory, 'profile-cache'), { recursive: true, mode: 0o700 });
  await writeFile(path, image, { mode: 0o600 });
  const cache = resolve(directory, 'profile-cache');
  const names = (await readdir(cache)).filter((n) => /^[a-f0-9]{64}\.jpg$/.test(n));
  if (names.length > 80) {
    const files = await Promise.all(
      names.map(async (n) => ({
        path: resolve(cache, n),
        at: (await stat(resolve(cache, n)).catch(() => ({ mtimeMs: 0 }))).mtimeMs,
      })),
    );
    for (const file of files.sort((a, b) => a.at - b.at).slice(0, names.length - 80))
      await unlink(file.path).catch(() => {});
  }
  return image;
}
