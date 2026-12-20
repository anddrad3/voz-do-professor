// Coordenadas locais em unidades do canvas. Y aponta para cima e Z para o visitante.
const tau = 2 * Math.PI;

function model(design) {
  const points = [];
  function stroke(curve, steps, size = 2) {
    for (let i = 0; i <= steps; i++) points.push([...curve(i / steps), size]);
  }
  function line(a, b, size) {
    const delta = b.map((v, i) => v - a[i]);
    const steps = Math.ceil(Math.hypot(...delta) / 1.65);
    if (steps) stroke((t) => a.map((v, i) => v + t * delta[i]), steps, size);
  }
  function ring(x, y, radius, depth, size) {
    stroke(
      (t) => [x + radius * Math.cos(t * tau), y, depth * Math.sin(t * tau)],
      Math.ceil(radius * 3.8),
      size,
    );
  }
  function path(vertices, size) {
    vertices.slice(1).forEach((v, i) => line(vertices[i], v, size));
  }
  design({ stroke, line, ring, path });
  return points;
}

function scales({ ring, stroke, line, path }) {
  // Base em degraus, coluna e travessão curvo.
  for (const [y, r] of [
    [-36, 22],
    [-33, 20],
    [-30, 13],
    [-28, 9],
    [-25, 5],
    [21, 5],
    [25, 5],
    [30, 4],
    [33, 3],
    [36, 1],
  ])
    ring(0, y, r, r * 0.5, 2.6);
  for (const x of [-2, 0, 2]) line([x, -27, 0], [x, 30, 0], 2.3);
  for (const side of [-1, 1]) {
    const x = 28 * side;
    stroke((t) => [side * 33 * t, 24 - 5 * Math.sin(t * 2.55), 0], 25, 3.6);
    for (const z of [-9, 9]) line([x, 20, 0], [x, -9, z], 1.5);
    path(
      [
        [x - 14, -9, 0],
        [x, 20, 0],
        [x + 14, -9, 0],
      ],
      2.35,
    );
    for (let i = 0; i <= 5; i++) {
      const r = 14 * Math.sqrt(1 - (i / 5.2) ** 2);
      ring(x, -9 - i * 1.45, r, r * 0.74, 2.3);
    }
  }
}

// Projeção esférica de Trabalhos e Estatísticas da versão 6.0.1.
function spheres(mask) {
  const world = [],
    graph = [];
  const land = atob(mask);
  for (let i = 0; i < 4800; i++) {
    const y = 1 - (2 * i) / 4800,
      a = i * 2.399963,
      r = Math.sqrt(1 - y * y);
    const j =
      Math.floor(90 - (Math.asin(y) * 180) / Math.PI) * 360 +
      Math.floor(((a * 180) / Math.PI) % 360);
    if ((land.charCodeAt(j >> 3) >> (j & 7)) & 1 || i % 21 === 0)
      world.push([40 * r * Math.sin(a), 40 * y, 40 * r * Math.cos(a), 1.6]);
  }
  for (let i = 0; i < 22; i++) {
    const a = i * 2.4,
      y = 1 - i / 11,
      r = Math.sqrt(1 - y * y);
    graph.push([40 * r * Math.cos(a), 40 * y, 40 * r * Math.sin(a), 7]);
  }
  return { world, graph };
}

function eye({ stroke }) {
  for (const side of [-1, 1]) {
    stroke(
      (t) => [
        (t - 0.5) * 86,
        side * 28 * Math.sin((t * tau) / 2),
        -9 + 11 * Math.sin((t * tau) / 2),
      ],
      68,
      3.5,
    );
    stroke(
      (t) => [
        (t - 0.5) * 86,
        side * 25 * Math.sin((t * tau) / 2),
        -9 - 8 * Math.sin((t * tau) / 2),
      ],
      62,
      1.8,
    );
  }
  for (const [r, z] of [
    [18, 2],
    [17, 6],
    [15, 9],
    [8, 13],
    [6, 15],
    [4, 16],
    [2, 17],
  ]) {
    stroke((t) => [r * Math.cos(t * tau), r * Math.sin(t * tau), z], Math.ceil(r * 3.8), 2.3);
  }
  for (let i = 0; i < 26; i++) {
    const a = (i * tau) / 26;
    stroke((t) => [(10 + 4 * t) * Math.cos(a), (10 + 4 * t) * Math.sin(a), 12 - 3 * t], 2, 1.5);
  }
}

function microphone(data) {
  const hand = [];
  // O original usa Y crescente para baixo, com extensão de -644 a 500.
  const centerY = (-644 + 500) / 2;
  for (let i = 0; i < data.length; i += 15) {
    const [x, y, z] = data.slice(i, i + 3);
    hand.push([(x * 38) / 500, ((centerY - y) * 38) / 500, (z * 38) / 500, 1.6]);
  }
  return hand;
}

export function menuModels({ hand, land }) {
  const { world, graph } = spheres(land);
  return {
    direitos: model(scales),
    trabalhos: world,
    voz: microphone(hand),
    estatisticas: graph,
    transparencia: model(eye),
  };
}
