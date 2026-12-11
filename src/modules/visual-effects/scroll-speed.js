// Pure timing policy: normal reading keeps the full gesture; fast navigation
// shortens both queued and already-running work, with a bounded reveal deadline.
export function scrollTiming(velocity = 0, queued = 0, speed = 1, maxSpeed = 4) {
  const motion = Math.min(1, Math.abs(velocity) / 1.8);
  return {
    speed: Math.min(maxSpeed, speed * (1 + motion * 3 + Math.min(queued, 36) / 36)),
    deadline: Math.round(900 - motion * 650),
  };
}
