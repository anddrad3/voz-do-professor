const metrics = ['reach', 'views', 'shares', 'saved', 'profile_visits', 'total_interactions'];
export function cleanMetrics(response) {
  const result = Object.fromEntries(metrics.map((k) => [k, null]));
  for (const item of response.data || []) {
    const value = item.total_value?.value ?? item.values?.[0]?.value;
    if (metrics.includes(item.name) && Number.isFinite(value) && value >= 0)
      result[item.name] = value;
  }
  return result;
}
export async function collectInstagramMetrics(db, meta, day) {
  if (!meta.followers || db.prepare('SELECT 1 FROM instagram_metrics WHERE day=?').get(day)) return;
  // Reserve once a day before I/O; a missing permission never becomes an endless retry.
  db.prepare('INSERT OR IGNORE INTO instagram_metrics(day,details) VALUES(?,?)').run(
    day,
    JSON.stringify({ status: 'collecting' }),
  );
  const posts = [];
  let followers = null,
    error = null;
  try {
    const profile = await meta.followers();
    if (Number.isInteger(profile.followers_count)) followers = profile.followers_count;
  } catch {
    error = 'Seguidores indisponíveis nesta autorização.';
  }
  for (const row of db
    .prepare(
      "SELECT id,media_id,payload,updated_at FROM instagram_queue WHERE status='published' AND media_id IS NOT NULL ORDER BY updated_at DESC LIMIT 20",
    )
    .all()) {
    try {
      posts.push({
        id: row.id,
        category: JSON.parse(row.payload).type,
        publishedAt: row.updated_at,
        ...cleanMetrics(await meta.insights(row.media_id)),
      });
    } catch {
      error =
        'Algumas métricas estão indisponíveis. Confira a permissão de insights da conexão utilizada; dados podem atrasar até 48h.';
      break;
    }
  }
  db.prepare('UPDATE instagram_metrics SET followers=?,details=? WHERE day=?').run(
    followers,
    JSON.stringify({ status: 'finished', posts, error, collectedAt: new Date().toISOString() }),
    day,
  );
}
export function instagramMetrics(db, period = { from: '2000-01', to: '2099-12' }) {
  const rows = db
    .prepare(
      'SELECT day,followers,details FROM instagram_metrics WHERE substr(day,1,7)>=? AND substr(day,1,7)<=? ORDER BY day DESC LIMIT 740',
    )
    .all(period.from, period.to);
  const latest = rows[0],
    previous = rows.find((r) => r.day !== latest?.day && r.followers !== null),
    detail = latest ? JSON.parse(latest.details) : {};
  const grouped = {};
  for (const post of detail.posts || []) {
    const hour = new Date(post.publishedAt).toLocaleTimeString('pt-BR', {
      timeZone: 'America/Sao_Paulo',
      hour: '2-digit',
    });
    const key = post.category + ' · ' + hour + 'h';
    grouped[key] ??= { label: key, posts: 0, views: null, shares: null, saved: null };
    grouped[key].posts++;
    for (const k of ['views', 'shares', 'saved'])
      if (post[k] !== null) grouped[key][k] = (grouped[key][k] || 0) + post[k];
  }
  return {
    available: !!latest && (latest.followers !== null || !!detail.posts?.length),
    reason:
      detail.error ||
      (latest
        ? 'Métricas oficiais de até 20 posts recentes. Dados indisponíveis não são estimados.'
        : 'A primeira coleta de métricas oficiais ainda não foi concluída. Nenhum dado é estimado.'),
    day: latest?.day || null,
    followers: latest?.followers ?? null,
    growth: latest?.followers != null && previous ? latest.followers - previous.followers : null,
    groups: Object.values(grouped),
    posts: detail.posts || [],
    history: rows.map((r) => {
      const posts = JSON.parse(r.details).posts || [];
      const measured = posts.filter((p) => Number.isFinite(p.views));
      return {
        day: r.day,
        followers: r.followers,
        views: measured.length ? measured.reduce((n, p) => n + p.views, 0) : null,
        measuredPosts: measured.length,
      };
    }),
    publications: db
      .prepare(
        "SELECT substr(updated_at,1,10) label,COUNT(*) value FROM instagram_queue WHERE status='published' AND substr(updated_at,1,7)>=? AND substr(updated_at,1,7)<=? GROUP BY label ORDER BY label",
      )
      .all(period.from, period.to),
    portalClicks: null,
    actualHours: db
      .prepare(
        "SELECT strftime('%Hh',updated_at,'-3 hours') label,COUNT(*) value FROM instagram_queue WHERE status='published' AND substr(updated_at,1,7)>=? AND substr(updated_at,1,7)<=? GROUP BY label ORDER BY label",
      )
      .all(period.from, period.to),
    plannedHours: db
      .prepare(
        "SELECT strftime('%Hh',planned_at,'-3 hours') label,COUNT(*) value FROM instagram_queue WHERE planned_at IS NOT NULL AND substr(planned_at,1,7)>=? AND substr(planned_at,1,7)<=? GROUP BY label ORDER BY label",
      )
      .all(period.from, period.to),
  };
}
