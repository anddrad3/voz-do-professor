// Scoped Web Animations: no screenshots, DOM clones, network or extra framework.
export const motionReduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const open =
  'polygon(0% 0%,100% 0%,100% 25%,100% 50%,100% 75%,100% 100%,0% 100%,0% 75%,0% 50%,0% 25%)';
const funnel =
  'polygon(4% 0%,96% 0%,94% 25%,80% 50%,65% 75%,53% 100%,47% 100%,35% 75%,20% 50%,6% 25%)';
const closed =
  'polygon(45% 0%,55% 0%,56% 25%,54% 50%,52% 75%,51% 100%,49% 100%,48% 75%,46% 50%,44% 25%)';
export function genieFrames(direction = 1, origin = '50% 90%') {
  return [
    {
      opacity: 1,
      transform: 'translateY(0) scale(1,1) skewX(0deg)',
      clipPath: open,
      transformOrigin: origin,
      offset: 0,
    },
    {
      opacity: 0.9,
      transform: `translateY(16px) scale(.86,.77) skewX(${direction * 4}deg)`,
      clipPath: funnel,
      transformOrigin: origin,
      offset: 0.55,
    },
    {
      opacity: 0,
      transform: `translateY(38px) scale(.1,.035) skewX(${direction * 8}deg)`,
      clipPath: closed,
      transformOrigin: origin,
      offset: 1,
    },
  ];
}
export function runGenie(root, entering, direction = 1, { fast = false } = {}) {
  if (motionReduced() || !root.animate) return null;
  root.getAnimations().forEach((a) => a.cancel());
  const rect = root.getBoundingClientRect();
  const active = document.querySelector(
    '.mobile-nav-main [aria-current="page"], .admin-nav-main [aria-current="page"], .navigation [aria-current="page"]',
  );
  const anchor = active?.getBoundingClientRect();
  const x =
    anchor && anchor.width
      ? Math.max(0, Math.min(rect.width, anchor.left + anchor.width / 2 - rect.left))
      : rect.width / 2;
  const y = Math.max(80, Math.min(rect.height, innerHeight - rect.top - 65));
  const frames = genieFrames(direction, `${x}px ${y}px`);
  return root.animate(
    fast
      ? [
          { opacity: 1, transform: 'translateY(5px) scale(.995)', clipPath: funnel },
          { opacity: 1, transform: 'none', clipPath: open },
        ]
      : entering
        ? [...frames].reverse().map((f) => ({ ...f, offset: 1 - f.offset }))
        : frames,
    {
      duration: fast ? 140 : entering ? 480 : 240,
      easing: entering ? 'cubic-bezier(.16,1,.3,1)' : 'cubic-bezier(.55,.06,.68,.19)',
    },
  );
}
