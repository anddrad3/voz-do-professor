// Public GETs only, bounded in-memory lifetime. No private API or persistent visitor data.
export const publicTtl = (path) => {
  if (path === '/config') return 15000;
  if (/^\/(statistics|diagnostics)(\?|$)/.test(path)) return 10000;
  if (
    /^\/(catalog\/content|record\/|history\/|versions|schools\/metadata|schools\/cities|schools\?)/.test(
      path,
    )
  )
    return 60000;
  return 0;
};
export function createPublicCache(load, now = Date.now) {
  const entries = new Map();
  return {
    seed(path, value) {
      if (publicTtl(path))
        entries.set(path, { until: now() + publicTtl(path), promise: Promise.resolve(value) });
    },
    get(path) {
      const ttl = publicTtl(path),
        previous = entries.get(path);
      if (previous && previous.until > now()) return previous.promise;
      if (!ttl) return load(path);
      if (entries.size >= 40) entries.delete(entries.keys().next().value);
      const entry = { until: now() + ttl, promise: Promise.resolve().then(() => load(path)) };
      entries.set(path, entry);
      entry.promise.catch(() => {
        if (entries.get(path) === entry) entries.delete(path);
      });
      return entry.promise;
    },
    clear() {
      entries.clear();
    },
  };
}
