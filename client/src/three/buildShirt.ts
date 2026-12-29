import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

/**
 * Transforma o molde planificado de uma camisa em volume.
 *
 * O molde vem de fotos reais: `curves` descreve o contorno da metade direita
 * (x >= 0, y pra baixo, origem na base do pescoço) e as texturas usam o mesmo
 * sistema de coordenadas. O corpo é o contorno "inflado": espessura zero nas
 * costuras, cheia no meio, e bordas abertas na gola, nos punhos e na barra.
 */
type Point = [number, number];
type CurveName = 'shoulder' | 'seam' | 'top' | 'cuff' | 'under' | 'side' | 'hem' | 'neckF' | 'neckB';
export interface ShirtShape {
  /** Muda a cada geração, pra não reaproveitar texturas antigas do cache. */
  version: number;
  /** [meia largura, margem acima do pescoço, altura total] das texturas. */
  frame: [number, number, number];
  curves: Record<CurveName, Point[]>;
  /** `false` quando as costas são só tecido liso, por falta de foto. */
  backPhoto?: boolean;
}

export const UNIT = 1 / 200;
const DEPTH = 50; // meia espessura máxima do tronco

const smooth = (a: number, b: number, v: number) => THREE.MathUtils.smoothstep(v, a, b);
const mirror = (p: Point[]) => p.map(([x, y]): Point => [-x, y]);

/** Divide a curva em `n` trechos de mesmo comprimento. */
function resample(curve: Point[], n: number): Point[] {
  const length = [0];
  for (let i = 1; i < curve.length; i++) length.push(length[i - 1] + Math.hypot(curve[i][0] - curve[i - 1][0], curve[i][1] - curve[i - 1][1]));
  let j = 0;
  return Array.from({ length: n + 1 }, (_, i): Point => {
    const d = (length[length.length - 1] * i) / n;
    while (j < curve.length - 2 && length[j + 1] < d) j++;
    const t = Math.min(1, (d - length[j]) / (length[j + 1] - length[j] || 1));
    return [curve[j][0] + (curve[j + 1][0] - curve[j][0]) * t, curve[j][1] + (curve[j + 1][1] - curve[j][1]) * t];
  });
}

/** Onde uma linha horizontal cruza o contorno, da esquerda pra direita. */
function crossings(polygon: Point[], y: number) {
  const found: number[] = [];
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[i];
    const b = polygon[j];
    if (a[1] > y !== b[1] > y) found.push(((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0]);
  }
  return found.sort((m, n) => m - n);
}

/** Espessura em cada ponto do molde: uma membrana presa nas costuras e solta nas aberturas. */
function thickness(shape: ShirtShape, neck: Point[], CELL: number) {
  const { curves: c, frame } = shape;
  const half = [...neck].reverse().concat(c.shoulder, c.top, c.cuff, [...c.under].reverse(), c.side, c.hem);
  const outline = half.concat(mirror(half).reverse());
  const open = [...neck, ...c.cuff, ...c.hem];
  const w = Math.ceil(frame[0] / CELL) + 3; // só a metade direita: o molde é simétrico
  const h = Math.ceil(frame[2] / CELL) + 6;
  const top = frame[1] + CELL * 2;
  const kind = new Uint8Array(w * h); // 0 costura/fora, 1 tecido, 2 abertura
  const reach = CELL * 2.2;
  for (const [px, py] of open)
    for (let j = Math.max(0, Math.ceil((py + top - reach) / CELL)); j < h && j * CELL - top <= py + reach; j++)
      for (let i = Math.max(0, Math.ceil((px - reach) / CELL)); i < w && i * CELL <= px + reach; i++)
        if (Math.hypot(px - i * CELL, py - (j * CELL - top)) < reach) kind[j * w + i] = 2;
  for (let j = 0; j < h; j++) {
    const cuts = crossings(outline, j * CELL - top);
    for (let i = 0; i < w; i++) {
      let left = 0;
      while (left < cuts.length && cuts[left] <= i * CELL + 0.01) left++;
      if (left % 2) kind[j * w + i] = 1;
    }
  }
  // vizinhos que puxam cada ponto (nada puxa pelo lado aberto), calculados uma vez só
  const cells: number[] = [];
  const links: number[] = [];
  for (let j = 1; j < h - 1; j++)
    for (let i = 0; i < w - 1; i++) {
      const k = j * w + i;
      if (!kind[k]) continue;
      const near = [i ? k - 1 : k + 1, k + 1, k - w, k + w].filter((n) => (kind[k] === 1 ? kind[n] !== 2 : kind[n] === 1));
      if (!near.length) continue;
      cells.push(k);
      // a última posição de `phi` é sempre zero: completa quem tem menos de quatro vizinhos
      links.push(...near, ...Array<number>(4 - near.length).fill(w * h), near.length);
    }
  const cell = Int32Array.from(cells);
  const link = Int32Array.from(links);
  const phi = new Float32Array(w * h + 1);
  for (let pass = 0; pass < 1500 / CELL; pass++) {
    let change = 0;
    for (let c = 0, l = 0; c < cell.length; c++, l += 5) {
      const k = cell[c];
      const mean = (phi[link[l]] + phi[link[l + 1]] + phi[link[l + 2]] + phi[link[l + 3]]) / link[l + 4];
      const delta = kind[k] === 1 ? 1.85 * (mean + 1 - phi[k]) : 0.999 * (mean - phi[k]);
      phi[k] += delta;
      change = Math.max(change, Math.abs(delta));
    }
    if (change < 0.02) break; // já assentou
  }
  const max = phi.reduce((a, b) => Math.max(a, b), 0);
  return (x: number, y: number) => {
    const gx = Math.min(w - 2, Math.abs(x) / CELL);
    const gy = THREE.MathUtils.clamp((y + top) / CELL, 0, h - 2);
    const i = Math.floor(gx);
    const j = Math.floor(gy);
    const [u, v] = [gx - i, gy - j];
    const at = (a: number, b: number) => phi[(j + b) * w + i + a];
    const value = (at(0, 0) * (1 - u) + at(1, 0) * u) * (1 - v) + (at(0, 1) * (1 - u) + at(1, 1) * u) * v;
    // pendurada, a camisa é mais fina no peito do que na barra
    return DEPTH * Math.sqrt(Math.max(0, value) / max) * (0.55 + 0.45 * smooth(0, 260, y));
  };
}

/** Superfície entre quatro bordas (retalho de Coons). `sewn` diz quais bordas têm espessura zero. */
function patch(top: Point[], bottom: Point[], left: Point[], right: Point[], sewn: (u: number, v: number) => boolean, place: (x: number, y: number, sewn: boolean) => number[]) {
  const nu = top.length - 1;
  const nv = left.length - 1;
  const position: number[] = [];
  const index: number[] = [];
  for (let j = 0; j <= nv; j++)
    for (let i = 0; i <= nu; i++) {
      const u = i / nu;
      const v = j / nv;
      const at = (k: 0 | 1) =>
        (1 - v) * top[i][k] + v * bottom[i][k] + (1 - u) * left[j][k] + u * right[j][k] -
        ((1 - u) * (1 - v) * top[0][k] + u * (1 - v) * top[nu][k] + (1 - u) * v * bottom[0][k] + u * v * bottom[nu][k]);
      position.push(...place(at(0), at(1), sewn(i, j)));
      if (i < nu && j < nv) {
        const a = j * (nu + 1) + i;
        index.push(a, a + nu + 1, a + 1, a + 1, a + nu + 1, a + nu + 2);
      }
    }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setIndex(index);
  return geometry;
}

/** `light` faz uma malha bem menor, pra cenas com muitas camisas. */
function panel(shape: ShirtShape, side: 1 | -1, light: boolean) {
  const [SEAM, SIDE, SHOULDER, NECK, rows] = light ? [10, 18, 5, 10, 10] : [34, 76, 18, 34, 44];
  const { curves: c, frame } = shape;
  const neckCurve = side > 0 ? c.neckF : c.neckB;
  const depth = thickness(shape, neckCurve, light ? 6 : 3);
  const place = (x: number, y: number, sewn: boolean) => {
    const h = sewn ? 0 : depth(x, y);
    // caimento: dobras longas que crescem em direção à barra
    const fold = Math.sin(x * 0.062 + side * 0.9 + 0.7 * Math.sin(y * 0.011)) * 5.5 * smooth(150, 540, y) * Math.min(1, h / 22) * (1 - smooth(120, 152, Math.abs(x)));
    return [x * UNIT, -y * UNIT, side * (h + fold) * UNIT];
  };

  const shoulder = resample(c.shoulder, SHOULDER);
  const neck = resample(neckCurve, NECK);
  const topHalf = [...neck].reverse().concat(shoulder.slice(1)); // centro -> ombro
  const top = mirror(topHalf).reverse().concat(topHalf.slice(1));
  const hemHalf = resample([...c.hem].reverse(), topHalf.length - 1);
  const hem = mirror(hemHalf).reverse().concat(hemHalf.slice(1));
  const seam = resample(c.seam, SEAM);
  const flank = seam.concat(resample(c.side, SIDE).slice(1));
  const last = top.length - 1;

  const parts = [
    // acima da axila a lateral é a costura da manga, por onde o volume continua
    patch(top, hem, mirror(flank), flank, (i, j) => (j === 0 && (i <= SHOULDER || i >= last - SHOULDER)) || ((i === 0 || i === last) && (j === 0 || j >= SEAM)), place),
  ];
  const [upper, under, cuff] = [resample(c.top, rows), resample(c.under, rows), resample(c.cuff, SEAM)];
  for (const s of [1, -1]) {
    const m = s > 0 ? (p: Point[]) => p : mirror;
    const sleeve = patch(m(seam), m(cuff), m(upper), m(under), (i) => i === 0 || i === SEAM, place);
    if (s > 0) sleeve.index!.array.reverse();
    parts.push(sleeve);
  }
  // solda corpo e mangas pra luz passar pela costura sem degrau
  const geometry = mergeVertices(mergeGeometries(parts), 1e-4);
  if (side < 0) geometry.index!.array.reverse();
  geometry.computeVertexNormals();

  const position = geometry.attributes.position;
  const uv = new Float32Array(position.count * 2);
  for (let i = 0; i < position.count; i++) {
    uv[i * 2] = (position.getX(i) / UNIT + frame[0]) / (frame[0] * 2);
    uv[i * 2 + 1] = 1 - (-position.getY(i) / UNIT + frame[1]) / frame[2];
  }
  geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return geometry;
}

export const buildFront = (shape: ShirtShape, light = false) => panel(shape, 1, light);
export const buildBack = (shape: ShirtShape, light = false) => panel(shape, -1, light);

/** Altura do trilho em relação à base do pescoço. */
export const RAIL_Y = 76 * UNIT;
const steel = () => new THREE.MeshStandardMaterial({ color: 0xb9c3ca, metalness: 0.9, roughness: 0.28 });

/** Cabide numa malha só, com a cor nos vértices: um desenho por camisa em vez de dois. */
export function hangerGeometry(shoulderEnd: Point) {
  const [arms, hook] = hangerCurves(shoulderEnd);
  const paint = (geometry: THREE.BufferGeometry, hex: number) => {
    const color = new THREE.Color(hex);
    const count = geometry.attributes.position.count;
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: count }, () => color.toArray()).flat(), 3));
    return geometry;
  };
  return mergeGeometries([
    paint(new THREE.TubeGeometry(arms, 24, 4.2 * UNIT, 6), 0x17191c),
    paint(new THREE.TubeGeometry(hook, 18, 2.6 * UNIT, 5), 0x9aa4ab),
  ]);
}

function hangerCurves(end: Point) {
  const vec = ([x, y]: Point) => new THREE.Vector3(x * UNIT, -y * UNIT, 0);
  const arm = [[end[0] - 12, end[1] + 9], [70, 9], [26, -6], [0, -12]] as Point[];
  const hook = [[0, -12], [0, -34], [7, -46], [17, -60], [14, -78], [0, -86], [-14, -79], [-17, -66]] as Point[];
  return [new THREE.CatmullRomCurve3([...arm, ...mirror(arm).reverse().slice(1)].map(vec)), new THREE.CatmullRomCurve3(hook.map(vec))];
}

export function buildHanger(shape: ShirtShape) {
  const [end] = shape.curves.shoulder.slice(-1);
  const [arms, hook] = hangerCurves(end);
  const plastic = new THREE.MeshStandardMaterial({ color: 0x17191c, roughness: 0.35 });
  const hanger = new THREE.Group();
  hanger.add(new THREE.Mesh(new THREE.TubeGeometry(arms, 60, 4.2 * UNIT, 10), plastic), new THREE.Mesh(new THREE.TubeGeometry(hook, 40, 2.6 * UNIT, 8), steel()));
  return hanger;
}

export function buildRail() {
  const rail = new THREE.Mesh(new THREE.CylinderGeometry(7 * UNIT, 7 * UNIT, 60, 24), steel());
  rail.rotation.z = Math.PI / 2;
  rail.position.y = RAIL_Y;
  return rail;
}
