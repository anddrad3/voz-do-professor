export const IMAGE_POLICY = 3;
export const IMAGE_GAP_POSTS = 60;
export const IMAGE_GAP_DAYS = 30;
export function imageKeys(record) {
  return [
    record.image,
    record.illustration?.file,
    record.illustration?.sourceUrl,
    ...(record.reelImages || []).flatMap((p) => [p.image, p.file, p.sourceUrl]),
  ].filter(Boolean);
}
export function recentImageKeys(db, item, now) {
  const rows = db
    .prepare(
      `SELECT id,payload,updated_at,status FROM instagram_queue
    WHERE id<>? AND (asset IS NOT NULL OR json_extract(payload,'$.instagramImagePolicy') IS NOT NULL)
    ORDER BY publication_seq DESC`,
    )
    .all(item.id);
  const cutoff = now - IMAGE_GAP_DAYS * 86400000;
  const keys = new Set();
  rows.forEach((row, index) => {
    // Reserve pending/ambiguous jobs as well, including their original photo.
    if (
      index < IMAGE_GAP_POSTS ||
      Date.parse(row.updated_at) >= cutoff ||
      !['published', 'export-ready', 'cancelled'].includes(row.status)
    ) {
      for (const key of imageKeys(JSON.parse(row.payload))) keys.add(key);
    }
  });
  return keys;
}
export function refreshUnsentImagePolicy(db) {
  // Only local previews with no Meta attempt can be rebuilt. Never touch an
  // issued container, a published post or an ambiguous delivery.
  const rows = db
    .prepare(
      `SELECT id,payload FROM instagram_queue WHERE attempts=0
    AND container_id IS NULL AND media_id IS NULL AND status IN ('identified','scheduled')`,
    )
    .all();
  for (const row of rows) {
    const record = JSON.parse(row.payload);
    if (
      record.instagramImagePolicy === IMAGE_POLICY ||
      record.instagramFormat === 'reel' ||
      record.image ||
      record.illustration?.file
    )
      continue;
    delete record.instagramTemplate;
    delete record.illustration;
    db.prepare('UPDATE instagram_queue SET payload=?,asset=NULL,caption=NULL WHERE id=?').run(
      JSON.stringify(record),
      row.id,
    );
  }
}
