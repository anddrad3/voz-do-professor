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

function caseModel({ stroke, line, path }) {
  const outline = (z) => {
    const corners = [
      [31, 21],
      [-31, 21],
      [-31, -26],
      [31, -26],
    ];
    corners.forEach(([x, y], i) => {
      const point = (t) => [
        x + 7 * Math.cos(((i + t) * tau) / 4),
        y + 7 * Math.sin(((i + t) * tau) / 4),
        z,
      ];
      stroke(point, 8, 2.7);
      const [u, v] = corners[(i + 1) % 4];
      line(point(1), [u + point(1)[0] - x, v + point(1)[1] - y, z], 2.7);
      line(point(0.5), [...point(0.5).slice(0, 2), -10], 2);
    });
  };
  outline(-10);
  outline(10);
  // Pontos esparsos nas duas faces deixam a profundidade visível ao girar.
  for (let y = -28; y < 26; y += 4)
    stroke(t => [t * 68 - 34, y, y > 7 ? 11 : -9], 17, 1.6);
  for (const z of [-4, 4])
    path(
      [
        [-14, 28, z],
        [-14, 36, z],
        [-10, 40, z],
        [10, 40, z],
        [14, 36, z],
        [14, 28, z],
      ],
      3,
    );
  for (const side of [-1, 1]) {
    path(
      [
        [38 * side, 11, 11],
        [30 * side, 5, 12],
        [7 * side, 0, 12],
      ],
      2.9,
    );
    line([side * 38, 11, -10], [side * 38, 11, 10], 2);
  }
  path(
    [
      [-6, 5, 14],
      [6, 5, 14],
      [6, -7, 14],
      [-6, -7, 14],
      [-6, 5, 14],
    ],
    3,
  );
  for (const x of [-3, 0, 3]) line([x, 3, 14], [x, -2, 14], 2);
}

function statistics({ line, path }) {
  for (const [x, top] of [
    [-26, -14],
    [0, -1],
    [26, 13],
  ]) {
    for (const z of [-8, 8]) {
      path(
        [
          [x - 7, -32, z],
          [x - 7, top, z],
          [x + 7, top, z],
          [x + 7, -32, z],
          [x - 7, -32, z],
        ],
        2.7,
      );
      for (const dx of [-7, 7]) line([x + dx, top, z], [x + dx, top, -8], 2);
    }
    for (let y = -30; y < top; y += 4) line([x - 6, y, 8], [x + 6, y, 8], 1.7);
  }
  line([-40, -38, 7], [40, -38, 7], 2.8);
  path(
    [
      [-37, 1, 4],
      [-15, 19, 4],
      [-3, 11, 4],
      [32, 38, 4],
    ],
    3.6,
  );
  path(
    [
      [17, 38, 4],
      [32, 38, 4],
      [31, 24, 4],
    ],
    3.6,
  );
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

export function menuModels(hand) {
  return {
    direitos: model(scales),
    trabalhos: model(caseModel),
    voz: microphone(hand),
    estatisticas: model(statistics),
    transparencia: model(eye),
  };
}
