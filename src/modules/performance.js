// Diagnostics stay on the device. No beacon, visitor identifier or analytics upload.
const measurements = { lcpMs: null, inpMs: null, cls: null, requests: [] };
let clsSession = 0,
  clsStart = 0,
  clsLast = 0;
function observe(type, callback, extra = {}) {
  if (
    typeof PerformanceObserver === 'undefined' ||
    !PerformanceObserver.supportedEntryTypes?.includes(type)
  )
    return;
  try {
    const observer = new PerformanceObserver((list) => callback(list.getEntries()));
    observer.observe({ type, buffered: true, ...extra });
  } catch {}
}
if (typeof window !== 'undefined') {
  observe('largest-contentful-paint', (entries) => {
    measurements.lcpMs = Math.round(entries.at(-1).startTime);
  });
  observe('layout-shift', (entries) => {
    for (const e of entries) {
      if (e.hadRecentInput) continue;
      if (e.startTime - clsLast > 1000 || e.startTime - clsStart > 5000) {
        clsSession = 0;
        clsStart = e.startTime;
      }
      clsSession += e.value;
      clsLast = e.startTime;
      measurements.cls = Math.max(measurements.cls || 0, clsSession);
    }
  });
  observe(
    'event',
    (entries) => {
      for (const e of entries)
        if (e.interactionId) measurements.inpMs = Math.max(measurements.inpMs || 0, e.duration);
    },
    { durationThreshold: 16 },
  );
}
export function recordRequest(path, duration, status, cached = false) {
  measurements.requests.push({
    route: path.split('?')[0].replace(/\/record\/[^/]+/, '/record/:id'),
    durationMs: Math.round(duration),
    status,
    cached,
  });
  measurements.requests = measurements.requests.slice(-50);
}
export function browserDiagnostics() {
  const navigation = performance.getEntriesByType('navigation')[0];
  const resources = performance.getEntriesByType('resource');
  const build = typeof __BUILD_INFO__ === 'undefined' ? null : __BUILD_INFO__;
  return {
    build,
    loadMs: navigation?.loadEventEnd ? Math.round(navigation.loadEventEnd) : null,
    ttfbMs: navigation ? Math.round(navigation.responseStart - navigation.requestStart) : null,
    lcpMs: measurements.lcpMs,
    inpEstimateMs: measurements.inpMs,
    cls: measurements.cls,
    requests: measurements.requests,
    resourceCount: resources.length,
    transferredBytes: resources.reduce((n, r) => n + (r.transferSize || 0), 0),
    cachedResources: resources.filter((r) => r.transferSize === 0 && r.decodedBodySize > 0).length,
    heapBytes: performance.memory?.usedJSHeapSize ?? null,
    cores: navigator.hardwareConcurrency ?? null,
    deviceMemoryGb: navigator.deviceMemory ?? null,
    connection: navigator.connection?.effectiveType || null,
    reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches,
    note: 'Medições deste navegador. INP é uma aproximação pela maior interação observada; não é o valor final nem percentil 75 de usuários.',
  };
}
