import { access, stat, unlink } from 'node:fs/promises';
import { resolve } from 'node:path';
import { imageKeys } from './instagram-image-policy.js';
export async function prepareReel(
  db,
  item,
  record,
  {
    day,
    exclude,
    freeImage,
    manualTest = false,
    ready = process.env.INSTAGRAM_REELS_ENABLED === 'true',
  },
) {
  if (
    !ready ||
    record.type !== 'Notícia' ||
    record.instagramReelDay ||
    (!manualTest &&
      db
        .prepare(
          "SELECT 1 FROM instagram_queue WHERE json_extract(payload,'$.instagramReelDay')=? LIMIT 1",
        )
        .get(day))
  )
    return false;
  const paths = [process.env.INSTAGRAM_REEL_AUDIO, process.env.INSTAGRAM_FFMPEG_PATH];
  if (paths.some((p) => !p)) return false;
  try {
    await Promise.all(paths.map((p) => access(p)));
  } catch {
    return false;
  }
  const reserved = new Set(exclude),
    photos = [];
  if (record.image) {
    photos.push({
      image: record.image,
      imageCredit: record.imageCredit,
      sourceUrl: record.sourceUrl,
    });
    reserved.add(record.image);
  } else if (record.illustration) {
    photos.push(record.illustration);
    imageKeys({ illustration: record.illustration }).forEach((k) => reserved.add(k));
  }
  while (photos.length < 3) {
    const next = await freeImage(
      { ...record, image: undefined, illustration: undefined },
      { exclude: reserved, alternatives: true },
    );
    if (!next || imageKeys({ illustration: next }).some((k) => reserved.has(k))) return false;
    photos.push(next);
    imageKeys({ illustration: next }).forEach((k) => reserved.add(k));
  }
  record.reelImages = photos;
  record.instagramFormat = 'reel';
  record.instagramReelDay = day;
  return true;
}
export async function reelStorageAvailable(db, directory, now) {
  // Expire only confirmed, old local videos. Meta posts, IDs and cover JPEGs remain intact.
  let bytes = 0;
  for (const row of db
    .prepare("SELECT id,asset,status,updated_at FROM instagram_queue WHERE asset LIKE '%.mp4'")
    .all()) {
    if (!/^[a-f0-9]{64}\.mp4$/.test(row.asset)) continue;
    const path = resolve(directory, row.asset);
    if (row.status === 'published' && now - Date.parse(row.updated_at) > 30 * 86400000) {
      await unlink(path).catch((e) => {
        if (e.code !== 'ENOENT') throw e;
      });
      db.prepare("UPDATE instagram_queue SET asset=NULL WHERE id=? AND status='published'").run(
        row.id,
      );
    } else bytes += (await stat(path).catch(() => ({ size: 0 }))).size;
  }
  return bytes < 75000000;
}
