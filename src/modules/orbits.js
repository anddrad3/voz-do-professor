import data from './orbits-data.json';
const land = atob(data.land);
const hand = [],
  world = [],
  graph = [];
// O modelo da mão usa Y crescente para baixo. Centralize a extensão
// vertical original (-644 a 500) antes de convertê-la para o eixo da cena.
const handCenterY = (-644 + 500) / 2;
for (let i = 0; i < data.hand.length; i += 15) {
  const [x, y, z] = data.hand.slice(i, i + 3);
  hand.push([x / 500, (handCenterY - y) / 500, z / 500]);
}
for (let i = 0; i < 4800; i++) {
  const y = 1 - (2 * i) / 4800,
    a = i * 2.399963,
    r = Math.sqrt(1 - y * y);
  const j =
    Math.floor(90 - (Math.asin(y) * 180) / Math.PI) * 360 + Math.floor(((a * 180) / Math.PI) % 360);
  if ((land.charCodeAt(j >> 3) >> (j & 7)) & 1 || i % 21 === 0)
    world.push([r * Math.sin(a), y, r * Math.cos(a)]);
}
for (let i = 0; i < 22; i++) {
  const a = i * 2.4,
    y = 1 - i / 11,
    r = Math.sqrt(1 - y * y);
  graph.push([r * Math.cos(a), y, r * Math.sin(a)]);
}
let animation;
export function orbits(nav) {
  cancelAnimationFrame(animation);
  const reduced = matchMedia('(prefers-reduced-motion:reduce)');
  const all = [...nav.querySelectorAll('canvas')].map((c) => {
    const v = {
      ctx: c.getContext('2d'),
      pts: { direitos: hand, trabalhos: world, estatisticas: graph }[c.dataset.orbit],
      aim: 0,
      k: 0,
    };
    c.parentElement.onpointerenter = () => (v.aim = 1);
    c.parentElement.onpointerleave = () => (v.aim = 0);
    return v;
  });
  let last = -100;
  function draw(t) {
    if (!reduced.matches) animation = requestAnimationFrame(draw);
    if (t - last < 42 || document.hidden || nav.getBoundingClientRect().bottom < 0) return;
    last = t;
    for (const v of all) {
      const { ctx, pts } = v;
      v.k += (v.aim - v.k) * 0.16;
      const ang = t * (pts === hand ? 0.00049 : 0.00065);
      ctx.clearRect(0, 0, 100, 100);
      ctx.fillStyle = ctx.strokeStyle =
        document.documentElement.dataset.theme === 'dark' ? '#ff2835' : '#bd0011';
      const prev = [];
      for (const [x, y, z] of pts) {
        const rot = ang + Math.sin(t / 210 + 4 * y) * v.k * 0.9;
        const depth = z * Math.cos(rot) - x * Math.sin(rot);
        const scale = pts === hand ? 38 : 40;
        const X =
          50 +
          scale * (x * Math.cos(rot) + z * Math.sin(rot)) +
          v.k * 7 * Math.sin(y * 12 + t / 110);
        const Y = 50 - scale * y + v.k * 4 * Math.sin(x * 10 + t / 210);
        ctx.globalAlpha = Math.min(1, Math.max(0.25, 0.65 + depth * 0.45));
        if (pts === graph) {
          for (const [u, w] of prev)
            if (Math.hypot(u - X, w - Y) < 35) {
              ctx.beginPath();
              ctx.moveTo(u, w);
              ctx.lineTo(X, Y);
              ctx.stroke();
            }
          prev.push([X, Y]);
          ctx.beginPath();
          ctx.arc(X, Y, 3.5, 0, Math.PI * 2);
          ctx.fill();
        } else ctx.fillRect(X, Y, 1.6, 1.6);
      }
    }
  }
  draw(0);
}
