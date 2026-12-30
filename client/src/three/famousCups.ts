import * as THREE from 'three';
import { box, lettering, mirror, plate, player, prism, tube, turn, type Build, type Kit, type Part, type Point } from '@/three/cupParts';

/** As taças que muitos clubes já levantaram, modeladas a partir de fotos. Todas com um de altura e o pé no zero. */

type Spot = [number, number, number];
const shift = (parts: Part[], [x, y, z]: Spot) => parts.map(([m, g]) => [m, g.translate(x, y, z)] as Part);

/** Bola de gomos: a esfera e as costuras do icosaedro truncado, em relevo. */
function football(ball: THREE.Material, seam: THREE.Material, radius: number, at: Spot): Part[] {
  const corners: THREE.Vector3[] = [];
  const p = new THREE.IcosahedronGeometry(1, 0).getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const v = new THREE.Vector3().fromBufferAttribute(p, i);
    if (!corners.some((c) => c.distanceTo(v) < 0.01)) corners.push(v);
  }
  const near = (a: THREE.Vector3) => corners.filter((b) => b !== a && b.distanceTo(a) < 1.1);
  const third = (a: THREE.Vector3, b: THREE.Vector3) => a.clone().lerp(b, 1 / 3).normalize();
  const parts: Part[] = [[ball, new THREE.SphereGeometry(radius, 48, 32)]];
  const line = (a: THREE.Vector3, b: THREE.Vector3) =>
    parts.push([seam, tube([0, 0.5, 1].map((t) => a.clone().lerp(b, t).normalize().multiplyScalar(radius * 1.004).toArray() as Spot), radius * 0.024, 6)]);
  for (const a of corners)
    for (const b of near(a)) {
      if (corners.indexOf(a) < corners.indexOf(b)) line(third(a, b), third(b, a));
      for (const c of near(a)) if (corners.indexOf(b) < corners.indexOf(c) && b.distanceTo(c) < 1.1) line(third(a, b), third(a, c));
    }
  return shift(parts, at);
}
/** Letras em volta de um anel. */
const around = (kit: Kit, text: string, radius: [number, number], y: number, height: number, ink: string, arc = Math.PI * 2, repeat = 1): Part => [
  lettering(kit, [text], (radius[0] * arc), height, ink, undefined, repeat),
  new THREE.CylinderGeometry(radius[1], radius[0], height, 72, 1, true, arc > 6 ? -Math.PI / 2 : -arc / 2, arc).translate(0, y, 0),
];
/** Placa curva pregada na base redonda. */
const badge = (radius: number, y: number, height: number, angle: number, arc: number) => new THREE.CylinderGeometry(radius, radius, height, 8, 1, true, angle - arc / 2, arc).translate(0, y, 0);

/** Libertadores: o globo de prata com duas alças e o jogador no alto, sobre a base de madeira coberta de placas dos campeões. */
export const libertadores: Build = (k) => {
  const parts: Part[] = [
    [k.mahogany, turn([[0, 0], [0.138, 0], [0.14, 0.006], [0.14, 0.024], [0.132, 0.032], [0.128, 0.044], [0.126, 0.05], [0.126, 0.372], [0, 0.372]])],
    [k.silver, turn([[0.128, 0.37], [0.13, 0.378], [0.124, 0.392], [0.118, 0.415], [0.109, 0.436], [0.104, 0.44], [0.106, 0.447], [0.095, 0.456], [0, 0.456]], true)],
    [k.satin, turn([[0.0865, 0.455], [0.0895, 0.46], [0.0895, 0.474], [0.0865, 0.479]])],
    [k.silver, turn([[0.086, 0.478], [0.074, 0.486], [0.052, 0.503], [0.038, 0.526], [0.032, 0.548]], true)],
    [k.satin, prism(8, 0.0315, 0.026, 0.546, 0.652)],
    [k.silver, turn([[0.026, 0.65], [0.034, 0.654], [0.034, 0.662], [0.02, 0.668], [0.026, 0.676], [0.036, 0.682], [0.03, 0.692]], true)],
    [k.silver, new THREE.SphereGeometry(0.1, 64, 40).translate(0, 0.785, 0)],
    [k.satin, turn([[0.1, 0.77], [0.1055, 0.771], [0.1065, 0.785], [0.1055, 0.799], [0.1, 0.8]])],
    around(k, 'COPA LIBERTADORES', [0.1072, 0.1072], 0.785, 0.021, '#1d2024', Math.PI * 2, 2),
    [k.satin, turn([[0, 0.905], [0.017, 0.905], [0.026, 0.884], [0.03, 0.876]].reverse() as Point[])],
    ...player(k.satin, [0, 0.9, 0], 0.112),
  ];
  // as alças: duas cornetas que saem da faixa do meio
  for (const g of mirror((s) => [turn([[0.012, 0], [0.012, 0.012], [0.016, 0.022], [0.0185, 0.027], [0.0225, 0.036], [0.025, 0.039], [0.024, 0.042], [0, 0.04]]).rotateZ(-s * Math.PI / 2).translate(s * 0.1, 0.785, 0)])) parts.push([k.silver, g]);
  // nove fileiras de placas, umas douradas e outras prateadas
  for (let row = 0; row < 9; row++)
    for (let i = 0; i < 9; i++) {
      const pick = (row * 5 + i * 7) % 6;
      parts.push([pick < 3 ? k.satinGold : pick < 5 ? k.satin : k.brass, badge(0.1272, 0.073 + row * 0.0342, 0.029, ((i + 0.5) * Math.PI * 2) / 9, 0.62)]);
      if (pick % 2) parts.push([pick < 3 ? k.mahogany : k.black, badge(0.1276, 0.076 + row * 0.0342, 0.0035, ((i + 0.5) * Math.PI * 2) / 9, 0.36)], [pick < 3 ? k.mahogany : k.black, badge(0.1276, 0.068 + row * 0.0342, 0.0025, ((i + 0.5) * Math.PI * 2) / 9, 0.24)]);
    }
  return parts;
};

/** Superfície lisa a partir de uma grade de pontos. */
function sheet(rows: number, cols: number, at: (u: number, v: number) => Spot, closed = false) {
  const g = new THREE.BufferGeometry(), position: number[] = [], index: number[] = [];
  for (let r = 0; r <= rows; r++) for (let c = 0; c <= cols; c++) position.push(...at(c / cols, r / rows));
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) {
      const a = r * (cols + 1) + c, b = a + cols + 1;
      index.push(a, a + 1, b, b, a + 1, b + 1);
    }
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Array((rows + 1) * (cols + 1) * 2).fill(0), 2));
  g.setIndex(index);
  g.computeVertexNormals();
  if (closed) {
    // a emenda da volta não pode aparecer
    const n = g.getAttribute('normal');
    for (let r = 0; r <= rows; r++) {
      const a = r * (cols + 1), b = a + cols;
      const mean = new THREE.Vector3().fromBufferAttribute(n, a).add(new THREE.Vector3().fromBufferAttribute(n, b)).normalize();
      n.setXYZ(a, ...mean.toArray());
      n.setXYZ(b, ...mean.toArray());
    }
  }
  return g;
}
/** Chapa curva com espessura: a frente segue `at`, o verso fica `depth` atrás. */
function slab(rows: number, cols: number, at: (u: number, v: number) => Spot, depth: number) {
  const behind = ([x, y, z]: Spot): Spot => [x, y, z - depth];
  const side = (u: number, flip: boolean) => sheet(rows, 1, (w, v) => ((w > 0.5) === flip ? behind(at(u, v)) : at(u, v)));
  const lid = (v: number, flip: boolean) => sheet(1, cols, (u, w) => ((w > 0.5) === flip ? behind(at(u, v)) : at(u, v)));
  return [sheet(rows, cols, at), sheet(rows, cols, (u, v) => behind(at(1 - u, v))), side(1, true), side(0, false), lid(1, true), lid(0, false)];
}
const ease = (t: number) => t * t * (3 - 2 * t);

/** Brasileirão, desde 2014: o corpo de prata que se abre em pontas, o losango de ouro com a bola na frente e a faixa verde sobre a base. */
export const brasileirao: Build = (k) => {
  const skin = (inset: number) =>
    sheet(48, 128, (u, v) => {
      const a = u * Math.PI * 2;
      const corner = Math.abs(Math.sin(a)) ** 3; // 1 nas pontas da esquerda e da direita
      const rim = 0.8 + 0.2 * corner;
      const y = 0.232 + v * (rim - 0.232), t = (y - 0.232) / 0.768;
      const waist = 0.185 - 0.05 * Math.sin(Math.min(1, t / 0.62) * Math.PI * 0.5) + 0.19 * ease(Math.max(0, (t - 0.3) / 0.7)) * (0.25 + 0.75 * corner);
      const r = waist - inset;
      return [Math.sin(a) * r, y, Math.cos(a) * r * (0.92 - 0.12 * t)];
    }, true);
  const inner = skin(0.007), flip = inner.getIndex()!;
  for (let i = 0; i < flip.count; i += 3) {
    const a = flip.getX(i);
    flip.setX(i, flip.getX(i + 1));
    flip.setX(i + 1, a);
  }
  inner.computeVertexNormals();
  // o painel dourado: pé largo, cintura, e o losango que termina em ponta
  const stem = new THREE.SplineCurve([[0.236, 0.128], [0.3, 0.094], [0.37, 0.074], [0.42, 0.078], [0.475, 0.103], [0.545, 0.142]].map(([y, w]) => new THREE.Vector2(y, w))).getPoints(60);
  const half = (y: number) => (y > 0.545 ? 0.142 * Math.max(0, 1 - (y - 0.545) / 0.3) : stem.reduce((a, b) => (Math.abs(b.x - y) < Math.abs(a.x - y) ? b : a)).y);
  const panel = slab(80, 24, (u, v) => {
    const y = 0.236 + v * 0.609, t = (y - 0.232) / 0.768, x = (u * 2 - 1) * half(y);
    const front = (0.185 - 0.05 * Math.sin(Math.min(1, t / 0.62) * Math.PI * 0.5) + 0.0475 * ease(Math.max(0, (t - 0.3) / 0.7))) * (0.92 - 0.12 * t);
    return [x, y, front + 0.016 - x * x * 1.6];
  }, 0.012);
  return [
    [k.silver, turn([[0, 0], [0.29, 0], [0.293, 0.006], [0.284, 0.03], [0.203, 0.216], [0, 0.218]])],
    [k.green, turn([[0.2, 0.216], [0.207, 0.217], [0.207, 0.229], [0.2, 0.23]])],
    [k.silver, turn([[0.2, 0.23], [0.2, 0.235], [0.1, 0.236], [0, 0.236]])],
    around(k, 'BRASILEIRÃO', [0.2625, 0.2325], 0.115, 0.07, '#b98e35', 1.9),
    [k.silver, skin(0)], [k.satin, inner], ...panel.map((g): Part => [k.gold, g]),
    ...football(k.gold, k.satinGold, 0.083, [0, 0.548, 0.152]),
  ];
};

/** Taça das Bolinhas: 156 esferas em treze andares, presas em hastes que crescem do meio para fora. */
export const bolinhas: Build = (k) => {
  const parts: Part[] = [
    [k.black, turn([[0, 0], [0.2, 0], [0.205, 0.008], [0.203, 0.02], [0.185, 0.032], [0.168, 0.036], [0.166, 0.066], [0.15, 0.076], [0.144, 0.11], [0, 0.11]])],
    [k.mahogany, box(0.27, 0.075, 0.27, 0, 0.147, 0)],
    [k.satin, plate(0.18, 0.045, 0.147, 0.1362)],
    [lettering(k, ['COPA BRASIL'], 0.17, 0.034, '#22252a'), plate(0.17, 0.034, 0.147, 0.1368)],
  ];
  const step = 0.0575, at = (i: number) => (i - 2) * step;
  const ball = (x: number, y: number, z: number, r: number) => parts.push([k.silver, new THREE.SphereGeometry(r, 14, 10).translate(x, y, z)]);
  const rod = (a: Spot, b: Spot, r = 0.0032) => {
    const from = new THREE.Vector3(...a), way = new THREE.Vector3(...b).sub(from), g = new THREE.CylinderGeometry(r, r, way.length(), 8, 1, true);
    parts.push([k.satin, g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), way.clone().normalize())).translate(...from.add(way.multiplyScalar(0.5)).toArray())]);
  };
  const levels = [0.975, 0.905, 0.84, 0.775, 0.715, 0.655];
  for (let i = 0; i < 5; i++)
    for (let j = 0; j < 5; j++) {
      const ring = Math.max(Math.abs(i - 2), Math.abs(j - 2)); // 2 na borda, 0 no centro
      const [x, z] = [at(i), at(j)];
      rod([x, 0.2, z], [x, 0.975, z], ring === 2 ? 0.0036 : 0.003);
      ball(x, 0.203, z, 0.0165);
      levels.slice(0, ring === 2 ? 4 : 6).forEach((y, n) => ball(x, y, z, 0.0225 - n * 0.0014));
      if (ring === 0) for (let n = 0; n < 7; n++) ball(x, 0.6 - n * 0.052, z, 0.013 - n * 0.0006);
    }
  // as travessas de cada andar
  for (const [n, y] of [...levels, 0.203].entries()) {
    const edge = n > 3 && n < 6 ? 1 : 2;
    for (let i = 2 - edge; i <= 2 + edge; i++) {
      rod([at(i), y, at(2 - edge)], [at(i), y, at(2 + edge)], 0.0022);
      rod([at(2 - edge), y, at(i)], [at(2 + edge), y, at(i)], 0.0022);
    }
  }
  return parts;
};

/** Série B, o modelo de 2025: tudo dourado, a chapa alta em curva, a pirâmide vazada e a bola na frente. */
export const serieB: Build = (k) => {
  const wall = slab(40, 24, (u, v) => {
    const y = 0.215 + v * 0.785, x = (u * 2 - 1) * (0.142 - 0.022 * Math.sin(v * Math.PI * 0.72) + 0.042 * v ** 4);
    return [x, y, -0.02 - 0.045 * v + x * x * 2.2];
  }, 0.052);
  // a pirâmide: três quinas grossas que se juntam no alto, com o vão por onde a bola aparece
  const leg = (from: Spot, w: number) => {
    const to = new THREE.Vector3(0, 0.735, 0.005), a = new THREE.Vector3(...from), way = to.clone().sub(a);
    return new THREE.CylinderGeometry(0.004, w, way.length(), 4).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), way.clone().normalize())).translate(...a.add(way.multiplyScalar(0.5)).toArray());
  };
  const cap = new THREE.ExtrudeGeometry(new THREE.Shape([[-0.063, 0.47], [0.063, 0.47], [0, 0.735]].map(([x, y]) => new THREE.Vector2(x, y))), { depth: 0.01, bevelEnabled: true, bevelSize: 0.003, bevelThickness: 0.003, bevelSegments: 2 });
  const c = cap.getAttribute('position');
  for (let i = 0; i < c.count; i++) c.setZ(i, c.getZ(i) + (0.735 - c.getY(i)) * 0.24);
  cap.computeVertexNormals();
  return [
    [k.gold, turn([[0, 0], [0.24, 0], [0.243, 0.006], [0.235, 0.03], [0.19, 0.205], [0.182, 0.216], [0, 0.22]])],
    around(k, 'SÉRIE B', [0.2275, 0.2075], 0.11, 0.06, '#8a641d', 1.1),
    ...wall.map((g): Part => [k.gold, g]),
    [lettering(k, ['BRASILEIRÃO', 'SÉRIE B'], 0.2, 0.1, '#8a641d'), plate(0.2, 0.1, 0.915, -0.045, -0.04)],
    [k.gold, leg([-0.118, 0.215, 0.115], 0.02)], [k.gold, leg([0.118, 0.215, 0.115], 0.02)], [k.gold, cap],
    ...football(k.gold, k.satinGold, 0.088, [0, 0.31, 0.075]),
  ];
};

/** Copa do Brasil, desde 2013: prata, as orelhas grandes, o anel com o nome solto da copa e o escudo da CBF. */
export const copaDoBrasil: Build = (k) => {
  const parts: Part[] = [
    [k.satin, turn([[0, 0], [0.268, 0], [0.272, 0.006], [0.27, 0.05], [0.262, 0.06], [0.258, 0.09], [0, 0.092]])],
    [k.silver, turn([[0.256, 0.088], [0.262, 0.096], [0.258, 0.112], [0.248, 0.12], [0.245, 0.215], [0.236, 0.234], [0.21, 0.244], [0, 0.246]])],
    [k.silver, turn([[0.188, 0.244], [0.192, 0.252], [0.186, 0.262], [0.182, 0.292], [0.166, 0.31], [0.124, 0.322], [0.108, 0.328], [0.112, 0.336], [0.1, 0.342]], true)],
    [k.satinGold, turn([[0.1, 0.34], [0.104, 0.346], [0.1, 0.354]])],
    // a copa: abre do pé, passa por dentro do anel, alarga no ombro e fecha na gola
    [k.silver, turn([[0.098, 0.352], [0.122, 0.375], [0.158, 0.425], [0.186, 0.49], [0.205, 0.57], [0.221, 0.67], [0.236, 0.77], [0.24, 0.84], [0.23, 0.885], [0.2, 0.913], [0.155, 0.927], [0.124, 0.932]], true, 96)],
    [k.silver, turn([[0.124, 0.93], [0.124, 0.978], [0.13, 0.986], [0.13, 0.997], [0.124, 1], [0.117, 0.996], [0.115, 0.94], [0, 0.93]])],
    // o anel afastado do corpo
    [k.silver, turn([[0.286, 0.512], [0.29, 0.506], [0.294, 0.512], [0.294, 0.594], [0.29, 0.6], [0.286, 0.594], [0.286, 0.512]])],
    [k.green, turn([[0.2935, 0.52], [0.2965, 0.521], [0.2965, 0.529], [0.2935, 0.53]])],
    [new THREE.MeshStandardMaterial({ color: 0xf2d13a, roughness: 0.45, envMap: k.gold.envMap }), turn([[0.2935, 0.53], [0.2965, 0.531], [0.2965, 0.538], [0.2935, 0.539]])],
    around(k, 'COPA DO BRASIL', [0.2952, 0.2952], 0.568, 0.052, '#a87a28', Math.PI * 2, 2),
  ];
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3 + Math.PI / 6;
    parts.push([k.silver, tube([[0.1, 0.36, 0], [0.19, 0.43, 0], [0.287, 0.515, 0]], 0.008, 20).rotateY(a)]);
  }
  for (const s of [1, -1]) {
    const ear = new THREE.CatmullRomCurve3(([[0.2, 0.895], [0.3, 0.93], [0.375, 0.925], [0.4, 0.86], [0.374, 0.75], [0.335, 0.64], [0.288, 0.56]] as Point[]).map(([x, h]) => new THREE.Vector3(s * x, h, 0)));
    const section = new THREE.Shape();
    section.absellipse(0, 0, 0.013, 0.034, 0, Math.PI * 2);
    parts.push([k.silver, new THREE.ExtrudeGeometry(section, { steps: 60, bevelEnabled: false, extrudePath: ear })]);
  }
  // o escudo: a cruz da CBF em relevo
  const crest = (points: Point[], depth: number) => new THREE.ExtrudeGeometry(new THREE.Shape(points.map(([a, b]) => new THREE.Vector2(a, b))), { depth, bevelEnabled: true, bevelSize: 0.003, bevelThickness: 0.003, bevelSegments: 2 });
  const lay = (g: THREE.BufferGeometry, out: number) => g.rotateX(0.1).translate(0, 0.8, 0.232 + out);
  parts.push([k.satin, lay(crest([[-0.092, -0.082], [0.092, -0.082], [0.092, 0.07], [0.06, 0.092], [-0.06, 0.092], [-0.092, 0.07]], 0.006), 0)]);
  const arm: Point[] = [[-0.018, 0.018], [-0.044, 0.066], [0.044, 0.066], [0.018, 0.018]];
  for (let q = 0; q < 4; q++) parts.push([k.gold, lay(crest([...arm, [0, 0]], 0.004).rotateZ((q * Math.PI) / 2), 0.009)]);
  parts.push([lettering(k, ['CBF'], 0.08, 0.036, '#1f2226'), lay(new THREE.PlaneGeometry(0.08, 0.036), 0.0185)]);
  return parts;
};

/** Copa do Nordeste: o balaio dourado de aros abertos, com as duas orelhas que nascem no pé. */
export const nordeste: Build = (k) => {
  const parts: Part[] = [[k.gold, turn([[0, 0], [0.265, 0], [0.268, 0.008], [0.25, 0.022], [0.212, 0.045], [0.205, 0.06], [0, 0.062]])]];
  const radius = (y: number) => 0.205 + 0.1 * ((y - 0.1) / 0.7) ** 1.25;
  for (let i = 0; i < 9; i++) {
    const y = 0.1 + i * 0.0875, r = radius(y);
    parts.push([k.gold, turn([[r - 0.006, y - 0.0165], [r, y - 0.0175], [r + 0.003, y], [r + 0.002, y + 0.0165], [r - 0.004, y + 0.0165], [r - 0.006, y - 0.0165]])]);
  }
  // cada orelha é uma fita só: sobe por dentro dos aros, dá a volta no alto e desce por fora até o pé
  const bar = new THREE.Shape([[-0.009, -0.024], [0.009, -0.024], [0.009, 0.024], [-0.009, 0.024]].map(([a, b]) => new THREE.Vector2(a, b)));
  for (const s of [1, -1])
    for (const z of [0.11, -0.11]) {
      const path = new THREE.CatmullRomCurve3(([[0.1, 0.055, 1], [0.1, 0.4, 1], [0.108, 0.72, 1], [0.145, 0.91, 0.75], [0.235, 0.985, 0.5], [0.34, 0.96, 0.35], [0.41, 0.86, 0.27], [0.412, 0.72, 0.25], [0.36, 0.5, 0.25], [0.285, 0.27, 0.25], [0.235, 0.05, 0.25]] as Spot[]).map(([a, b, c]) => new THREE.Vector3(s * a, b, z * c)));
      parts.push([k.gold, new THREE.ExtrudeGeometry(bar, { steps: 120, bevelEnabled: false, extrudePath: path })]);
    }
  return parts;
};

/** Sul-Americana: o globo de prata com estrelas foscas, a faixa com o nome, as hastes que o seguram e a base de placas. */
export const sulAmericana: Build = (k) => {
  const parts: Part[] = [
    [k.black, turn([[0, 0], [0.2, 0], [0.204, 0.007], [0.2, 0.026], [0.184, 0.034], [0.18, 0.04], [0, 0.04]])],
    [k.satin, turn([[0.176, 0.038], [0.178, 0.046], [0.176, 0.19], [0.168, 0.2], [0.13, 0.205], [0, 0.206]])],
    [k.silver, new THREE.SphereGeometry(0.193, 72, 48).translate(0, 0.807, 0)],
    [k.silver, turn([[0.196, 0.778], [0.216, 0.78], [0.219, 0.788], [0.219, 0.824], [0.216, 0.832], [0.196, 0.834]])],
    around(k, 'COPA SUDAMERICANA', [0.2202, 0.2202], 0.806, 0.036, '#2a2d31', Math.PI * 2, 2),
    [k.satin, new THREE.CylinderGeometry(0.047, 0.047, 0.014, 40).rotateX(Math.PI / 2).translate(0, 0.45, 0.062)],
    [k.gold, new THREE.TorusGeometry(0.042, 0.004, 10, 40).translate(0, 0.45, 0.07)],
  ];
  for (let row = 0; row < 3; row++) for (let i = 0; i < 10; i++) parts.push([k.silver, badge(0.1795, 0.072 + row * 0.048, 0.04, ((i + 0.5) * Math.PI) / 5, 0.56)]);
  for (let i = 0; i < 4; i++) {
    const path = new THREE.CatmullRomCurve3(([[0.1, 0.2], [0.075, 0.33], [0.07, 0.47], [0.1, 0.6], [0.165, 0.71], [0.208, 0.785]] as Point[]).map(([r, h]) => new THREE.Vector3(r, h, 0)));
    const bar = new THREE.Shape();
    bar.absellipse(0, 0, 0.011, 0.02, 0, Math.PI * 2);
    parts.push([k.silver, new THREE.ExtrudeGeometry(bar, { steps: 60, bevelEnabled: false, extrudePath: path }).rotateY(Math.PI / 4 + (i * Math.PI) / 2)]);
  }
  // estrelas foscas coladas na esfera
  const shape = (r: number) => new THREE.Shape(Array.from({ length: 10 }, (_, i) => new THREE.Vector2(Math.sin((i * Math.PI) / 5) * (i % 2 ? r * 0.42 : r), Math.cos((i * Math.PI) / 5) * (i % 2 ? r * 0.42 : r))));
  for (let i = 0; i < 10; i++) {
    const g = new THREE.ShapeGeometry(shape(0.042)).translate(0, 0, 0.191), up = i % 2 ? 0.62 : -0.62;
    parts.push([k.satin, g.scale(1, 1, 1.018).rotateX(-up).rotateY((i * Math.PI) / 5).translate(0, 0.807, 0)]);
  }
  return parts;
};

/** Recopa Sul-Americana: a bola de ouro sobre o feixe de lâminas douradas e prateadas, na base preta de dois degraus. */
export const recopa: Build = (k) => {
  const parts: Part[] = [
    [k.matte, box(0.56, 0.085, 0.36, 0, 0.0425, 0)],
    [k.matte, box(0.48, 0.15, 0.29, 0, 0.16, 0)],
    [k.brass, plate(0.2, 0.055, 0.043, 0.1805)],
    [lettering(k, ['RECOPA'], 0.18, 0.045, '#2b2008'), plate(0.18, 0.045, 0.043, 0.181)],
    [k.satin, new THREE.CylinderGeometry(0.066, 0.066, 0.008, 48).rotateX(Math.PI / 2).translate(0, 0.16, 0.147)],
    [k.green, new THREE.TorusGeometry(0.052, 0.006, 8, 48).translate(0, 0.16, 0.151)],
    [k.gold, new THREE.CylinderGeometry(0.024, 0.024, 0.006, 6).rotateX(Math.PI / 2).translate(0, 0.16, 0.152)],
    [k.satinGold, turn([[0, 0.234], [0.105, 0.234], [0.105, 0.244], [0.07, 0.25], [0.052, 0.27], [0.05, 0.62], [0.036, 0.66], [0.036, 0.685], [0.048, 0.7], [0.052, 0.712], [0.03, 0.72], [0, 0.72]])],
    ...football(k.gold, k.satinGold, 0.148, [0, 0.852, 0]),
  ];
  // lâminas de altura desigual, cortadas em bisel, com varas de prata entre elas
  for (let i = 0; i < 8; i++) {
    const tall = i % 2 ? 0.6 : 0.655, blade = new THREE.Shape([[-0.021, 0.243], [0.021, 0.243], [0.03, tall - 0.03], [-0.03, tall]].map(([x, y]) => new THREE.Vector2(x, y)));
    parts.push([i % 2 ? k.brass : k.gold, new THREE.ExtrudeGeometry(blade, { depth: 0.01, bevelEnabled: true, bevelSize: 0.002, bevelThickness: 0.002, bevelSegments: 1 }).rotateX(0.075).translate(0, 0, 0.075).rotateY((i * Math.PI) / 4)]);
    parts.push([k.silver, new THREE.CylinderGeometry(0.0125, 0.0125, 0.33, 14).translate(0, 0.41, 0.079).rotateY((i * Math.PI) / 4 + Math.PI / 8)]);
  }
  return parts;
};
