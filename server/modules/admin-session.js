import { IDLE_MINUTES, DEFAULT_IDLE_MINUTES } from '../../shared/admin-session.js';
export function idleMinutes(db, userId) {
  const value = Number(
    db.prepare('SELECT value FROM metadata WHERE key=?').get('owner-idle:' + userId)?.value,
  );
  return IDLE_MINUTES.includes(value) ? value : DEFAULT_IDLE_MINUTES;
}
export function sessionTiming(db, session) {
  if (!session) return { idleMinutes: DEFAULT_IDLE_MINUTES, idleDeadline: null };
  const minutes = idleMinutes(db, session.user_id);
  const last = db
    .prepare('SELECT last_activity FROM admin_session_activity WHERE token=?')
    .get(session.token)?.last_activity;
  return {
    idleMinutes: minutes,
    absoluteDeadline: session.expires,
    idleDeadline: Math.min(session.expires, (last ?? Date.now()) + minutes * 60000),
  };
}
