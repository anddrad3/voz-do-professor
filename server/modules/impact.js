// Public projection. Never serialize a raw Meta profile, captions or signed media URLs.
export function impactSummary(db, { from, to, state, category }, features) {
  const news =
    features.content && (!category || category === 'Notícia')
      ? db
          .prepare(
            `
 SELECT r.id,json_extract(r.data,'$.title') title,sum(p.total) AS reads
 FROM page_views p JOIN records r ON r.id=p.record_id
 WHERE r.status='published' AND r.demo=0 AND r.kind='content'
 AND json_extract(r.data,'$.type')='Notícia' AND (?='' OR json_extract(r.data,'$.state')=?)
 AND substr(p.day,1,7) BETWEEN ? AND ?
 GROUP BY r.id HAVING reads>0 ORDER BY reads DESC,r.id LIMIT 3`,
          )
          .all(state || '', state || '', from, to)
      : [];
  let feed = null;
  try {
    const snapshot = JSON.parse(
      db.prepare("SELECT value FROM metadata WHERE key='instagram-profile'").get()?.value || '{}',
    );
    const day = snapshot.updatedAt?.slice(0, 10);
    if (
      /^\d{4}-\d{2}-\d{2}$/.test(day) &&
      day.slice(0, 7) >= from &&
      day.slice(0, 7) <= to &&
      Array.isArray(snapshot.posts)
    ) {
      const posts = snapshot.posts
        .slice(0, 50)
        .filter((p) => p.timestamp?.slice(0, 7) >= from && p.timestamp?.slice(0, 7) <= to);
      const counts = (field) => {
        const values = posts.map((p) => p[field]).filter((n) => Number.isSafeInteger(n) && n >= 0);
        return values.length
          ? { sum: values.reduce((a, b) => a + b, 0), samples: values.length }
          : null;
      };
      if (posts.length)
        feed = { day, likes: counts('like_count'), comments: counts('comments_count') };
    }
  } catch {
    /* An incomplete social snapshot cannot block editorial statistics. */
  }
  return { news, feed };
}
