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
  // Coluna torneada, base circular e pratos côncavos suspensos em quatro pontos.
  for (const [y, r] of [
    [-34, 21],
    [-32, 21],
    [-29, 16],
    [-27, 10],
    [-24, 6],
    [20, 5],
    [24, 5],
    [28, 4],
    [32, 3],
    [35, 1],
  ])
    ring(0, y, r, r, 2.5);
  for (let i = 0; i < 6; i++) {
    const a = (i * tau) / 6;
    const x = 3 * Math.cos(a),
      z = 3 * Math.sin(a);
    line([x, -25, z], [x, 29, z], 1.8);
  }
  for (const side of [-1, 1]) {
    const x = 28 * side;
    for (const z of [-2, 2])
      stroke((t) => [side * 33 * t, 24 - 5 * Math.sin(t * 2.55), z], 25, 2.8);
    ring(x, 20, 3, 3, 2);
    for (const [dx, dz] of [
      [14, 0],
      [0, 14],
    ])
      path(
        [
          [x - dx, -9, -dz],
          [x, 20, 0],
          [x + dx, -9, dz],
        ],
        2.1,
      );
    for (let i = 0; i <= 5; i++) {
      const r = 14 * Math.sqrt(1 - (i / 5.2) ** 2);
      ring(x, -9 - i * 1.55, r, r, i === 0 ? 2.8 : 1.9);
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
  // As pálpebras envolvem o globo. A íris em relevo é visível nas duas faces.
  for (const side of [-1, 1]) {
    for (const z of [-8, 8]) {
      stroke(
        (t) => {
          const arch = Math.sin(t * Math.PI);
          return [(t - 0.5) * 84, side * 27 * arch, z * Math.cos(t * Math.PI)];
        },
        62,
        2.6,
      );
    }
    for (const [r, z] of [
      [17, 13],
      [15, 16],
      [8, 20],
      [6, 21],
      [4, 22],
      [2, 22],
    ]) {
      stroke(
        (t) => [r * Math.cos(t * tau), r * Math.sin(t * tau), side * z],
        Math.ceil(r * 3.8),
        2.2,
      );
    }
    for (let i = 0; i < 22; i++) {
      const a = (i * tau) / 22;
      stroke(
        (t) => [(9 + 5 * t) * Math.cos(a), (9 + 5 * t) * Math.sin(a), side * (20 - 4 * t)],
        3,
        1.55,
      );
    }
  }
  // As extremidades fecham a espessura das pálpebras nos cantos.
  for (const x of [-42, 42]) stroke((t) => [x, 0, 16 * t - 8], 9, 2);
  // Meridianos discretos ligam as duas íris, inclusive na vista de perfil.
  for (let i = 0; i < 14; i++) {
    const a = (i * tau) / 14;
    stroke(
      (t) => {
        const z = 26 * t - 13,
          r = Math.sqrt(458 - z * z);
        return [r * Math.cos(a), r * Math.sin(a), z];
      },
      12,
      1.5,
    );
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

// Mesma velocidade do globo. A defasagem evita que os dois fiquem de perfil juntos.
export const orbitSpeed = 0.00065;
export function drawSolid(ctx, points, t, hover, eye) {
  const spread = t && hover > 0.01 ? hover : 0;
  const angle = t ? t * orbitSpeed + (eye ? 0.88 : 0) : 0;
  const tilt = t ? (eye ? 0.09 : 0.24) + 0.06 * Math.sin(angle) : 0;
  const ct = Math.cos(tilt),
    st = Math.sin(tilt);
  const ca = Math.cos(angle),
    sa = Math.sin(angle);
  for (const [x, y, z, size] of points) {
    const ripple = spread ? Math.sin(t / 210 + y / 10) * spread * 0.9 : 0;
    const a = ripple ? Math.cos(angle + ripple) : ca;
    const b = ripple ? Math.sin(angle + ripple) : sa;
    const dx = x * a + z * b;
    const dz = z * a - x * b;
    const depth = dz * ct + y * st;
    const perspective = 230 / (230 - depth);
    // A mesma ondulação do globo, com grãos menores e margem para a perspectiva.
    const width = size * perspective * (1 - spread * 0.3);
    let X = dx * perspective;
    let Y = -(y * ct - dz * st) * perspective;
    if (spread) {
      const margin = 50 - width / 2;
      X += spread * Math.min(7, margin - Math.abs(X)) * Math.sin(y * 0.3 + t / 110);
      Y += spread * Math.min(4, margin - Math.abs(Y)) * Math.sin(x / 4 + t / 210);
    }
    ctx.globalAlpha = Math.max(0.11, Math.min(1, 0.55 + depth * 0.019));
    ctx.fillRect(50 + X - width / 2, 50 + Y - width / 2, width, width);
  }
}
