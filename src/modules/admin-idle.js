export function createIdleGuard({ ping, expire }) {
  let running = false,
    deadline = 0,
    absoluteDeadline = Infinity,
    lastObserved = 0,
    minutes = 15,
    lastSent = 0,
    busy = false;
  const channel =
    typeof BroadcastChannel === 'function' ? new BroadcastChannel('voz-owner-session') : null;
  function stop(notify = false) {
    running = false;
    deadline = 0;
    if (notify) channel?.postMessage({ type: 'logout' });
  }
  function end() {
    if (!running) return;
    stop(true);
    void expire();
  }
  function check() {
    if (running && Date.now() >= deadline) end();
  }
  async function activity(event) {
    if (!event.isTrusted || !running || document.visibilityState !== 'visible') return;
    check();
    if (!running) return;
    if (Date.now() - lastObserved < 1000) return;
    lastObserved = Date.now();
    deadline = Math.min(absoluteDeadline, Date.now() + minutes * 60000);
    channel?.postMessage({ type: 'activity', deadline, minutes });
    if (busy || Date.now() - lastSent < 15000) return;
    lastSent = Date.now();
    busy = true;
    try {
      const result = await ping();
      if (running) {
        minutes = result.idleMinutes;
        deadline = result.idleDeadline;
        channel?.postMessage({ type: 'activity', deadline, minutes });
      }
    } catch {
      // Network failure cannot grant extra idle time indefinitely; the server remains authoritative.
    } finally {
      busy = false;
    }
  }
  for (const type of ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchstart', 'input'])
    document.addEventListener(type, activity, { passive: true });
  document.addEventListener('visibilitychange', check);
  window.addEventListener('pageshow', check);
  window.addEventListener('focus', check);
  setInterval(check, 1000);
  if (channel)
    channel.onmessage = ({ data }) => {
      if (!running) return;
      if (data?.type === 'logout') end();
      else if (
        data?.type === 'activity' &&
        [5, 15, 30, 60].includes(data.minutes) &&
        Number.isFinite(data.deadline)
      ) {
        minutes = data.minutes;
        deadline = Math.min(absoluteDeadline, data.deadline);
      }
    };
  return {
    start(data) {
      minutes = data.idleMinutes || 15;
      absoluteDeadline = data.absoluteDeadline || Infinity;
      deadline = data.idleDeadline;
      running = !!deadline;
      lastSent = 0;
      check();
    },
    stop,
    configure(value) {
      minutes = value;
      deadline = Math.min(deadline, Date.now() + minutes * 60000);
    },
  };
}
