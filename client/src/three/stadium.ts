import * as THREE from 'three';
import type { ArenaSpec, StadiumModel } from '@/utils/stadiums';
import { arena, spanOf } from '@/three/arena';

/**
 * Maquetes dos estádios, em metros: x é o comprimento do campo, z a largura, y a altura.
 * As fontes estão nas obras de cada estádio; onde não há planta, a medida vem das fotos e é aproximada.
 */
export type V3 = [number, number, number];
export type Hex = number;
/** Um ponto do contorno e a direção para fora do campo. */
export interface Spot { x: number; z: number; nx: number; nz: number }
type Shade = Hex | ((i: number, row: number) => Hex);

const tint = new THREE.Color();
const pick = (shade: Shade, i: number, row = 0) => (typeof shade === 'number' ? shade : shade(i, row));
/** Sorteio que dá sempre o mesmo resultado, para a maquete não mudar a cada visita. */
export const chance = (n: number) => {
  const v = Math.sin(n * 127.1 + 11.7) * 43758.5453;
  return v - Math.floor(v);
};

/** Junta tudo em uma geometria só, com a cor em cada vértice: a maquete inteira sai em um desenho. */
export class Clay {
  private at: number[] = [];
  private color: number[] = [];

  tri(a: V3, b: V3, c: V3, color: Hex, light = 1) {
    this.at.push(...a, ...b, ...c);
    tint.set(color).multiplyScalar(light);
    for (let i = 0; i < 3; i++) this.color.push(tint.r, tint.g, tint.b);
  }
  quad(a: V3, b: V3, c: V3, d: V3, color: Hex, light = 1) {
    this.tri(a, b, c, color, light);
    this.tri(a, c, d, color, light);
  }
  /** Caixa com o pé em `y`, virada `turn` radianos. */
  box(x: number, y: number, z: number, w: number, h: number, d: number, color: Hex, turn = 0, top: Hex = color) {
    const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
    const p = (sx: number, up: number, sz: number): V3 => {
      const [px, pz] = [(sx * w) / 2, (sz * d) / 2];
      return [x + px * cos + pz * sin, y + up * h, z - px * sin + pz * cos];
    };
    const ring = [[-1, 1], [1, 1], [1, -1], [-1, -1]];
    ring.forEach(([ax, az], i) => {
      const [bx, bz] = ring[(i + 1) % 4];
      this.quad(p(ax, 0, az), p(bx, 0, bz), p(bx, 1, bz), p(ax, 1, az), color);
    });
    this.quad(p(-1, 1, 1), p(1, 1, 1), p(1, 1, -1), p(-1, 1, -1), top);
    this.quad(p(-1, 0, -1), p(1, 0, -1), p(1, 0, 1), p(-1, 0, 1), color);
  }
  /** Barra reta entre dois pontos. */
  bar(a: V3, b: V3, thick: number, color: Hex) {
    const from = new THREE.Vector3(...a), to = new THREE.Vector3(...b);
    const along = to.clone().sub(from).normalize();
    const side = new THREE.Vector3().crossVectors(along, Math.abs(along.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0)).setLength(thick / 2);
    const up = new THREE.Vector3().crossVectors(along, side).setLength(thick / 2);
    const corner = (at: THREE.Vector3, s: number, u: number) => at.clone().addScaledVector(side, s).addScaledVector(up, u).toArray() as V3;
    const ring = [[1, 1], [-1, 1], [-1, -1], [1, -1]];
    ring.forEach(([s, u], i) => {
      const [s2, u2] = ring[(i + 1) % 4];
      this.quad(corner(from, s, u), corner(from, s2, u2), corner(to, s2, u2), corner(to, s, u), color);
    });
  }
  /** Poste redondo, mais fino em cima. */
  pole(x: number, z: number, y0: number, y1: number, r0: number, r1: number, color: Hex, sides = 10) {
    for (let i = 0; i < sides; i++) {
      const [a, b] = [i, i + 1].map((k) => (k / sides) * Math.PI * 2);
      const p = (t: number, r: number, y: number): V3 => [x + Math.cos(t) * r, y, z + Math.sin(t) * r];
      this.quad(p(a, r0, y0), p(b, r0, y0), p(b, r1, y1), p(a, r1, y1), color);
      this.tri(p(a, r1, y1), p(b, r1, y1), [x, y1, z], color);
    }
  }
  /** Leva um perfil (distância do campo, altura) por um trecho do contorno. */
  sweep(path: Spot[], profile: [number, number][], shade: Shade) {
    for (let i = 0; i + 1 < path.length; i++)
      for (let k = 0; k + 1 < profile.length; k++) {
        const [d, y] = profile[k], [e, h] = profile[k + 1];
        this.quad(out(path[i], d, y), out(path[i + 1], d, y), out(path[i + 1], e, h), out(path[i], e, h), pick(shade, i, k));
      }
  }
  /** Fecha a ponta de um perfil. */
  cap(spot: Spot, profile: [number, number][], color: Hex) {
    for (let k = 1; k + 1 < profile.length; k++) this.tri(out(spot, ...profile[0]), out(spot, ...profile[k]), out(spot, ...profile[k + 1]), color);
  }
  slab(path: Spot[], profile: [number, number][], shade: Shade, edge: Hex) {
    this.sweep(path, [...profile, profile[0]], shade);
    this.cap(path[0], profile, edge);
    this.cap(path[path.length - 1], profile, edge);
  }
  /** Arquibancada em degraus. Devolve onde ela termina: distância e altura. */
  steps(path: Spot[], o: { from?: number; front: number; base?: number; rows: number; depth: number; rise: number; step: Shade; seat?: (i: number, row: number) => Hex | null; side?: Hex }) {
    const { from = 0, front, rows, depth, rise, step, seat, side } = o;
    const height = (r: number) => front + r * rise;
    for (let i = 0; i + 1 < path.length; i++) {
      const [a, b] = [path[i], path[i + 1]];
      for (let r = 0; r < rows; r++) {
        const d = from + r * depth, y = height(r), low = r ? height(r - 1) : (o.base ?? 0);
        const color = pick(step, i, r);
        this.quad(out(a, d, low), out(b, d, low), out(b, d, y), out(a, d, y), color, 0.86);
        this.quad(out(a, d, y), out(b, d, y), out(b, d + depth, y), out(a, d + depth, y), color, 0.97 + chance(i * 31 + r) * 0.05);
        const chair = seat?.(i, r);
        if (chair == null) continue;
        const [s, back, light] = [d + depth * 0.35, d + depth * 0.85, 0.93 + chance(i * 17 + r * 3) * 0.14];
        this.quad(out(a, s, y + 0.24), out(b, s, y + 0.24), out(b, back, y + 0.24), out(a, back, y + 0.24), chair, light);
        this.quad(out(a, back, y + 0.24), out(b, back, y + 0.24), out(b, back + 0.06, y + 0.62), out(a, back + 0.06, y + 0.62), chair, light * 1.06);
      }
    }
    if (side !== undefined)
      for (const end of [path[0], path[path.length - 1]])
        for (let r = 0; r < rows; r++) {
          const d = from + r * depth, floor = o.base ?? 0;
          this.quad(out(end, d, floor), out(end, d + depth, floor), out(end, d + depth, height(r)), out(end, d, height(r)), side);
        }
    return { d: from + rows * depth, y: height(rows - 1) };
  }
  tree(x: number, z: number, height: number, seed: number) {
    this.pole(x, z, 0, height * 0.55, 0.5, 0.28, 0x6d5c49, 6);
    const blobs = 5;
    for (let k = 0; k < blobs; k++) {
      const spread = height * 0.17;
      const [cx, cy, cz] = [x + (chance(seed + k) - 0.5) * spread * 2, height * (0.42 + (k / blobs) * 0.5), z + (chance(seed * 3 + k) - 0.5) * spread * 2];
      const size = height * (0.2 - k * 0.012);
      const ball = new THREE.IcosahedronGeometry(size, 1).toNonIndexed().getAttribute('position');
      const p = (i: number): V3 => {
        const [bx, by, bz] = [ball.getX(i), ball.getY(i), ball.getZ(i)];
        const wob = 0.82 + chance(Math.round(bx * 9) + Math.round(by * 7) * 5 + Math.round(bz * 8) * 11 + seed) * 0.34;
        return [cx + bx * wob, cy + by * wob * 0.8, cz + bz * wob];
      };
      for (let i = 0; i < ball.count; i += 3) this.tri(p(i), p(i + 1), p(i + 2), 0x4a6540, 0.85 + chance(seed + i + k) * 0.3);
    }
  }
  house(x: number, z: number, w: number, d: number, h: number, wall: Hex, roof: Hex, turn = 0) {
    this.box(x, 0, z, w, h, d, wall, turn);
    const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
    const p = (px: number, y: number, pz: number): V3 => [x + px * cos + pz * sin, y, z - px * sin + pz * cos];
    const [a, b, rise, ridge] = [w / 2 + 0.5, d / 2 + 0.5, h + Math.min(w, d) * 0.22, Math.max(0, w / 2 - d / 2)];
    this.quad(p(-a, h, b), p(a, h, b), p(ridge, rise, 0), p(-ridge, rise, 0), roof);
    this.quad(p(a, h, -b), p(-a, h, -b), p(-ridge, rise, 0), p(ridge, rise, 0), roof, 0.9);
    this.tri(p(a, h, b), p(a, h, -b), p(ridge, rise, 0), roof, 0.95);
    this.tri(p(-a, h, -b), p(-a, h, b), p(-ridge, rise, 0), roof, 0.95);
  }
  mesh(material: THREE.Material) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(this.at, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(this.color, 3));
    geometry.computeVertexNormals();
    const mesh = new THREE.Mesh(geometry, material);
    mesh.castShadow = mesh.receiveShadow = true;
    return mesh;
  }
}

export const out = (s: Spot, d: number, y: number): V3 => [s.x + s.nx * d, y, s.z + s.nz * d];
/** Trecho reto. */
export function line(x0: number, z0: number, x1: number, z1: number, nx: number, nz: number): Spot[] {
  const n = Math.max(1, Math.round(Math.hypot(x1 - x0, z1 - z0)));
  return Array.from({ length: n + 1 }, (_, i) => ({ x: x0 + ((x1 - x0) * i) / n, z: z0 + ((z1 - z0) * i) / n, nx, nz }));
}
export const arc = (cx: number, cz: number, r: number, from: number, to: number, n: number): Spot[] =>
  Array.from({ length: n + 1 }, (_, i) => {
    const t = from + ((to - from) * i) / n;
    return { x: cx + Math.cos(t) * r, z: cz + Math.sin(t) * r, nx: Math.cos(t), nz: Math.sin(t) };
  });
const join = (...parts: Spot[][]) => parts.flatMap((p, i) => (i ? p.slice(1) : p));

// ——— gramado

const PITCH = [105, 68] as const;
const AROUND = 4;
/** O campo pintado numa tela, com as medidas de verdade. `wear` é quanto barro aparece. */
function pitch(wear: number, stripes: boolean, colors: [string, string], lines = true) {
  const k = 10;
  const canvas = document.createElement('canvas');
  canvas.width = (PITCH[0] + AROUND * 2) * k;
  canvas.height = (PITCH[1] + AROUND * 2) * k;
  const g = canvas.getContext('2d')!;
  g.fillStyle = colors[0];
  g.fillRect(0, 0, canvas.width, canvas.height);
  if (stripes) {
    g.fillStyle = colors[1];
    const band = (PITCH[0] * k) / 18;
    for (let i = 0; i < 18; i += 2) g.fillRect(AROUND * k + i * band, 0, band, canvas.height);
  }
  for (let i = 0; i < 2600; i++) {
    const [x, y, r] = [chance(i) * canvas.width, chance(i + 0.5) * canvas.height, 3 + chance(i + 0.25) * 16];
    g.fillStyle = i % 2 ? 'rgba(20,40,10,.05)' : 'rgba(230,240,170,.05)';
    g.fillRect(x, y, r, r);
  }
  g.translate(AROUND * k, AROUND * k);
  g.scale(k, k);
  // o barro nasce nas áreas e no meio, onde se pisa mais
  const spots = [[3, 34, 7], [102, 34, 7], [52, 34, 9], [12, 30, 8], [92, 38, 8], [40, 8, 10], [66, 60, 10], [28, 50, 8], [78, 16, 9]];
  for (const [i, [x, y, r]] of [...spots, ...spots.map(([x, y, r]) => [105 - x, y * 0.7 + 8, r * 0.8])].entries()) {
    const fade = g.createRadialGradient(x, y, 0, x, y, r);
    fade.addColorStop(0, `rgba(168,132,86,${wear * (0.6 + chance(i) * 0.4)})`);
    fade.addColorStop(1, 'rgba(168,132,86,0)');
    g.fillStyle = fade;
    g.save();
    g.translate(x, y);
    g.scale(1.5, 0.8);
    g.translate(-x, -y);
    g.fillRect(x - r, y - r, r * 2, r * 2);
    g.restore();
  }
  g.strokeStyle = `rgba(255,255,255,${!lines ? 0 : wear > 0.5 ? 0.7 : 0.95})`;
  g.lineWidth = 0.24;
  g.strokeRect(0, 0, ...PITCH);
  g.beginPath();
  g.moveTo(52.5, 0);
  g.lineTo(52.5, 68);
  g.moveTo(61.65, 34);
  g.arc(52.5, 34, 9.15, 0, Math.PI * 2);
  g.stroke();
  for (const side of [0, 1]) {
    g.save();
    if (side) {
      g.translate(105, 68);
      g.rotate(Math.PI);
    }
    g.strokeRect(0, 13.84, 16.5, 40.32);
    g.strokeRect(0, 24.84, 5.5, 18.32);
    g.beginPath();
    g.arc(11, 34, 9.15, -0.925, 0.925);
    g.stroke();
    g.restore();
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(PITCH[0] + AROUND * 2, PITCH[1] + AROUND * 2).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map, roughness: 1 }));
  mesh.position.y = 0.06;
  mesh.receiveShadow = true;
  return mesh;
}
function goals(clay: Clay, half = 52.5) {
  for (const s of [-1, 1]) {
    const x = s * half, back = x + s * 2;
    for (const z of [-3.66, 3.66]) {
      clay.bar([x, 0, z], [x, 2.44, z], 0.16, 0xffffff);
      clay.bar([x, 2.44, z], [back, 0, z], 0.06, 0xd8d8d8);
    }
    clay.bar([x, 2.44, -3.66], [x, 2.44, 3.66], 0.16, 0xffffff);
    clay.bar([back, 0.05, -3.66], [back, 0.05, 3.66], 0.06, 0xd8d8d8);
  }
}

// ——— refletores

export interface Lamp { at: V3; toward: V3 }
/** Cabeça de refletor: a chapa e as lâmpadas, viradas para o campo. */
export function lampHead(clay: Clay, lamps: V3[], [x, y, z]: V3, cols: number, rows: number, size: number) {
  const turn = Math.atan2(-x, -z);
  const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
  clay.box(x, y - (rows * size) / 2, z, cols * size, rows * size, 0.4, 0x8d949b, turn);
  for (let c = 0; c < cols; c++)
    for (let r = 0; r < rows; r++) {
      const [px, pz] = [(c - (cols - 1) / 2) * size, 0.4];
      lamps.push([x + px * cos + pz * sin, y + (r - (rows - 1) / 2) * size, z - px * sin + pz * cos]);
    }
}

// ——— Ressacada

const BLUE = 0x2673c4, NAVY = 0x223f9c, SKY = 0x35a0e2, YELLOW = 0xe2ba36, CONCRETE = 0xb5b2aa, BRICK = 0xb4693f, WHITE = 0xf0f1ee;

function ressacada(clay: Clay, year: number, lamps: V3[]): Lamp[] {
  const painted = year >= 2010, tall = year >= 2009, roofA = year >= 2006, lit = year >= 1986;
  const [cx, cz, r] = [38, 16, 30];
  const w = cz + r, l = cx + r;
  const half = Math.PI / 2, n = 34;
  // na ordem do contorno, a partir da ponta direita da social A
  const A = line(cx, w, -cx, w, 0, 1);
  const left = join(arc(-cx, cz, r, half, half * 2, n), line(-l, cz, -l, -cz, -1, 0), arc(-cx, -cz, r, half * 2, half * 3, n));
  const D = line(-cx, -w, cx, -w, 0, -1);
  const right = join(arc(cx, -cz, r, -half, 0, n), line(l, -cz, l, cz, 1, 0), arc(cx, cz, r, 0, half, n));
  const ring = join(A, left, D, right);

  // entre o campo e a mureta: grama e a pista de concreto
  clay.sweep(ring, [[-3.6, 0.1], [0, 0.1]], painted ? 0x9aa0a3 : 0xb3a893);

  const step = painted ? 0xa9b0b6 : CONCRETE;
  const aisle = (i: number) => roofA && i % 13 === 6;
  const low = { front: 1.6, rows: 11, depth: 0.82, rise: 0.42 };
  const stairs = (i: number) => (aisle(i) ? YELLOW : step);
  // as cadeiras chegaram à social A em 2006 e ao resto na obra terminada em 2010
  const seats = (color: Hex) => (i: number) => (aisle(i) ? null : color);

  // C e E são as curvas ao lado da social D, até um pouco depois do meio da curva
  const cut = Math.round(n * 0.62);
  const leftLow = painted ? left.slice(0, left.length - cut) : left;
  const rightLow = painted ? right.slice(cut) : right;
  for (const [part, color] of [[leftLow, NAVY], [rightLow, NAVY]] as const) {
    const end = clay.steps(part, { ...low, step: stairs, seat: painted ? seats(color) : undefined, side: step });
    outerWall(clay, part, end.d, end.y + 1.1, year);
  }
  if (!tall) {
    const end = clay.steps(D, { ...low, step: stairs });
    outerWall(clay, D, end.d, end.y + 1.1, year);
  }

  // social A: a parte de baixo segue o anel; a de cima é o prédio com cabines e cobertura
  const seatA = roofA ? seats(painted ? NAVY : 0x3c62b0) : undefined;
  const lowA = clay.steps(A, { ...low, step: stairs, seat: seatA });
  const wide = roofA ? A : A.slice(8, -8);
  const upper = clay.steps(wide, { from: lowA.d, front: lowA.y + 1.4, rows: 13, depth: 0.82, rise: 0.5, step: stairs, seat: seatA, side: painted ? BLUE : CONCRETE });
  if (!roofA) for (const part of [A.slice(0, 9), A.slice(-9)]) outerWall(clay, part, lowA.d, lowA.y + 1.1, year);
  const [backA, topA] = [upper.d + 4, upper.y + 5.4];
  const facade = painted ? BLUE : roofA ? BRICK : 0xa8a59c;
  // cabines: vidro escuro entre lajes claras
  clay.slab(wide, [[upper.d, upper.y], [upper.d, topA], [backA, topA], [backA, 0], [backA - 0.5, 0], [backA - 0.5, upper.y]], (i, k) => (k === 0 ? (i % 4 ? 0x2b3640 : WHITE) : facade), facade);
  clay.sweep(wide, [[upper.d - 0.05, upper.y + 2.3], [upper.d - 0.05, upper.y + 2.9]], WHITE);
  for (let i = 0; i < wide.length; i += 6) {
    const at = out(wide[i], backA + 0.25, 0);
    clay.box(at[0], 0, at[2], 0.9, topA, 0.7, painted ? WHITE : 0xc9c5bb);
  }
  for (const y of [4.6, 8.6, 12.4]) clay.sweep(wide, [[backA + 0.08, y], [backA + 0.08, y + 1.5]], (i) => (i % 6 === 0 || i % 6 === 5 ? facade : 0x33424f));
  const roofFront = roofA ? 1.5 : 9;
  const roofColor = painted ? 0x4f86c4 : roofA ? 0xdcdcd6 : 0x57554f;
  clay.slab(roofA ? A : wide, [[roofFront, topA + 2.6], [backA + 1.5, topA + 0.3], [backA + 1.5, topA - 0.3], [roofFront, topA + 1.9]], (_, k) => (k === 0 ? roofColor : painted ? BLUE : roofColor), painted ? BLUE : roofColor);
  for (let i = 1; i < wide.length; i += 9) clay.bar(out(wide[i], upper.d, topA - 1), out(wide[i], roofFront + 5, topA + 1.5), 0.35, 0xd5d8da);

  if (tall) {
    // social D; em 2010 ganha as curvas C e E, camarotes e cobertura
    const whole = painted ? join(left.slice(-cut - 1), D, right.slice(0, cut + 1)) : D;
    const mid = (whole.length - 1) / 2;
    const seat = (i: number, row: number) => {
      if (Math.abs(i - mid) % 13 < 0.9 && i !== mid) return null;
      // o escudo desenhado nas cadeiras: contorno branco, faixa em cima e listras
      const u = Math.abs(i - mid), v = (row - 5) / 15, edge = 8 * Math.min(1, Math.sqrt(Math.max(0, v) * 2.2));
      if (v < 0 || v > 1 || u > edge) return SKY;
      return v > 0.74 || u > edge - 1.2 || v < 0.1 || Math.round(u) % 3 === 0 ? WHITE : NAVY;
    };
    const gap = (i: number) => Math.abs(i - mid) % 13 < 0.9 && i !== mid;
    const end = clay.steps(whole, { front: 1.6, rows: 26, depth: 0.82, rise: 0.47, step: (i) => (gap(i) ? YELLOW : step), seat: painted ? seat : undefined, side: painted ? BLUE : CONCRETE });
    if (!painted) {
      clay.sweep(whole, [[end.d, end.y], [end.d, end.y + 1.1], [end.d + 0.3, end.y + 1.1], [end.d + 0.3, end.y - 0.6], [end.d - 14, 1]], CONCRETE);
      for (let i = 0; i < whole.length; i += 7) {
        clay.bar(out(whole[i], end.d, 0), out(whole[i], end.d, end.y), 0.6, CONCRETE);
        clay.bar(out(whole[i], end.d + 5, 0), out(whole[i], end.d, end.y - 1), 0.25, BLUE);
        clay.bar(out(whole[i], end.d + 5, 0), out(whole[i], end.d + 5, 9), 0.25, BLUE);
      }
      clay.sweep(whole, [[end.d + 5, 8.9], [end.d + 5, 9.2]], BLUE);
      clay.sweep(whole, [[end.d + 5, 4.4], [end.d + 5, 4.7]], BLUE);
    } else {
      const back = end.d + 5, top = end.y + 6.4;
      clay.slab(whole, [[end.d, end.y], [end.d, top], [back, top], [back, 0], [back - 0.5, 0], [back - 0.5, end.y]], (i, k) => (k === 0 ? (i % 5 ? 0x25313c : WHITE) : BLUE), BLUE);
      clay.sweep(whole, [[end.d - 0.08, end.y + 2.6], [end.d - 0.08, end.y + 3.5]], WHITE);
      for (let i = 0; i < whole.length; i += 6) {
        const at = whole[i], [x, , z] = out(at, back + 0.25, 0);
        clay.box(x, 0, z, 0.9, top, 0.7, WHITE, Math.atan2(at.nx, at.nz));
      }
      for (const y of [4.4, 8.6, 12.8]) clay.sweep(whole, [[back + 0.08, y], [back + 0.08, y + 1.5]], (i) => (i % 6 === 0 || i % 6 === 5 ? BLUE : 0x33424f));
      clay.slab(whole, [[3.5, top + 2.6], [back + 1.5, top + 0.2], [back + 1.5, top - 0.5], [3.5, top + 1.6]], (_, k) => (k === 0 ? 0x5a7391 : BLUE), BLUE);
    }
  }

  // bancos de reservas e placas em volta do campo
  for (const x of [-20, 20]) clay.box(x, 0, 41, 11, 2, 1.6, painted ? NAVY : 0xe9e9e4);
  const ads = painted ? [NAVY, WHITE, YELLOW, SKY] : [WHITE, 0xc8402f, 0xf2f2ee, 0x2f6fae];
  for (const [x, z, turn] of [...[-36, -24, -12, 0, 12, 24, 36].map((x) => [x, -40, 0]), ...[-22, -12, 12, 22].flatMap((z) => [[-59, z, half], [59, z, half]])])
    clay.box(x, 0, z, 9, 0.9, 0.15, ads[Math.abs(Math.round(x + z)) % 4], turn);

  if (tall) {
    // 2009: 5 × 3 m. 2024: 64 m², na proporção de 16 × 4
    const [bw, bh] = year >= 2024 ? [16, 4] : [5, 3];
    const x = -l - 10.5;
    for (const z of [-bw / 3, bw / 3]) clay.box(x - 0.4, 0, z, 0.5, 9, 0.5, 0x59616a);
    clay.box(x - 0.2, 8.6, 0, 0.6, bh + 0.6, bw + 0.6, 0x20262c);
    clay.quad([x + 0.15, 8.9, -bw / 2], [x + 0.15, 8.9, bw / 2], [x + 0.15, 8.9 + bh, bw / 2], [x + 0.15, 8.9 + bh, -bw / 2], year >= 2024 ? 0x3d8fe0 : 0x141a14, year >= 2024 ? 1.6 : 1);
  }

  for (const [x, z, seed] of [[-92, 58, 1], [-96, -40, 2], [94, 52, 3], [98, -52, 4], [-84, -72, 5], [86, 74, 6]]) clay.tree(x, z, 9 + chance(seed) * 4, seed);
  if (!lit) return [];
  // as torres de trás foram abraçadas pela arquibancada nova
  const towers: V3[] = [[-46, 43, w + 27], [46, 43, w + 27], [-33, 43, -w - 17], [33, 43, -w - 17]];
  for (const at of towers) {
    clay.pole(at[0], at[2], 0, 41, 1.35, 0.95, painted ? 0xf4f5f3 : 0xbdbab1, 14);
    lampHead(clay, lamps, at, 6, 5, 1.05);
  }
  return towers.map((at) => ({ at, toward: [at[0] * 0.3, 0, at[2] * 0.1] }));
}

/** O muro de fora do anel: concreto, depois tijolo com placas, depois azul com pilares brancos. */
function outerWall(clay: Clay, path: Spot[], d: number, top: number, year: number) {
  const wall: Shade = year >= 2010 ? BLUE : year >= 2006 ? (i, k) => (k === 1 ? BRICK : i % 8 ? WHITE : CONCRETE) : CONCRETE;
  clay.sweep(path, [[d, top - 1.1], [d, top], [d + 0.35, top]], year >= 2010 ? 0xd7dde2 : CONCRETE);
  clay.sweep(path, [[d + 0.35, top], [d + 0.35, 3], [d + 0.35, 0]], wall);
  for (let i = 0; i < path.length; i += 6) {
    const at = path[i], [x, , z] = out(at, d + 0.6, 0);
    clay.box(x, 0, z, 0.7, top, 0.6, year >= 2010 ? WHITE : 0xc2beb4, Math.atan2(at.nx, at.nz));
  }
}

// ——— Adolfo Konder

const WOOD = 0x8a6d4c, LIME = 0xe8e4d8, OLD_BLUE = 0x7fb0cc, TILE = 0x9c5a3c, EARTH = 0xa8835a;

function adolfoKonder(clay: Clay, year: number, lamps: V3[]): Lamp[] {
  const gone = year >= 1983, late = year >= 1980, covered = year >= 1960, lit = year >= 1951;
  const [x0, x1, z0, z1] = [-64, 64, -62, 48];

  // as árvores altas atrás dos gols, que ficaram de pé até depois da demolição
  const grove = late ? [[-60, -48, 21], [-59, -38, 24], [-61, -27, 23], [-58, -17, 19], [-60, 34, 13], [59, -40, 17], [58, -30, 21], [60, -20, 23], [58, -9, 20], [60, 2, 18], [57, 11, 14]] : covered ? [[-60, -42, 15], [-59, -28, 16], [59, -32, 13], [60, -14, 15], [59, 4, 12]] : [[-61, -44, 9], [60, -30, 8]];
  for (const [i, [x, z, h]] of grove.entries()) if (!gone || i % 3 !== 1) clay.tree(x, z, h, i + 1);

  if (gone) {
    // 1983: o entulho e os montes de terra no lugar das arquibancadas
    for (let i = 0; i < 70; i++) {
      const [x, z] = [(chance(i) - 0.5) * 116, 40 + chance(i + 0.4) * 8 - (i % 3 === 0 ? 86 : 0)];
      const s = 1.2 + chance(i + 0.7) * 3.4;
      clay.house(x, z, s * 2.4, s * 2, 0.2 + chance(i + 0.2) * 0.5, i % 4 ? EARTH : 0xb9b2a6, i % 4 ? 0x93704a : 0xc8c2b6, chance(i + 0.9) * 3);
    }
    for (const [x, z, turn] of [[-20, 24, 0.5], [24, -30, -0.8]]) {
      clay.box(x, 0.4, z, 5, 1.6, 2.4, 0xe0a020, turn);
      clay.box(x, 2, z, 1.8, 1.5, 2, 0x3b3b38, turn);
      clay.box(x + Math.cos(turn) * 3.4, 0.2, z - Math.sin(turn) * 3.4, 0.5, 1.9, 3.4, 0xc48a18, turn);
    }
    return [];
  }

  goals(clay);
  // muros do terreno
  const far = late ? OLD_BLUE : LIME;
  const wall = (x: number, z: number, w: number, d: number, color: Hex) => clay.box(x, 0, z, w, 2.8, d, color);
  wall(0, z0, x1 - x0, 0.4, far);
  wall(x0, (z0 + z1) / 2, 0.4, z1 - z0, far);
  wall(x1, (z0 + z1) / 2, 0.4, z1 - z0, LIME);
  wall(0, z1, x1 - x0, 0.4, LIME);

  // alambrado com estacas
  const fence = [line(-55, -36.4, 55, -36.4, 0, -1), line(-55, 36.4, 55, 36.4, 0, 1)];
  for (const side of fence) {
    for (let i = 0; i < side.length; i += 3) clay.bar([side[i].x, 0, side[i].z], [side[i].x, covered ? 1.9 : 1.1, side[i].z], 0.13, covered ? 0x5b4a3c : WOOD);
    for (const y of covered ? [0.6, 1.2, 1.8] : [1.05]) clay.bar([-55, y, side[0].z], [55, y, side[0].z], 0.06, 0x7b7265);
  }

  // degraus do lado de lá, descobertos em todas as fotos
  const across = line(-46, -37.6, covered ? 48 : 20, -37.6, 0, -1);
  clay.steps(across, { front: 0.4, rows: covered ? 7 : 4, depth: 0.8, rise: 0.4, step: late ? 0x9d978c : 0xbab3a4, side: 0x9d978c });
  const bank = clay.steps(across, { from: covered ? 5.6 : 3.2, front: covered ? 2.8 : 1.6, rows: 1, depth: 2.5, rise: 0, step: 0x8f8a5c, side: EARTH });
  clay.sweep(across, [[bank.d, bank.y], [bank.d + 5, 0]], EARTH);

  if (!covered) {
    clay.steps(line(-30, 38, 30, 38, 0, 1), { front: 0.4, rows: 5, depth: 0.8, rise: 0.4, step: 0xc3bcad, side: 0xb3ac9d });
  } else if (!late) {
    // três arquibancadas cobertas, de madeira, como na foto de 1960
    for (const x of [-37, -9, 19]) {
      const front = line(x - 11, 38.2, x + 11, 38.2, 0, 1);
      const end = clay.steps(front, { front: 1, rows: 8, depth: 0.8, rise: 0.45, step: 0xb9b2a3, side: LIME });
      clay.sweep(front, [[end.d, end.y], [end.d, 6.2]], LIME);
      canopy(clay, front, 6.4, 7.4, 0x8b8579);
    }
    clay.house(50, 42.5, 13, 8, 4, LIME, TILE);
  } else {
    // duas cobertas compridas encostadas no muro da rua: a maior de telha clara, a outra de telha velha
    for (const [a, b, roof] of [[-55, -9, 0xc9c4b8], [-7, 21, TILE]] as const) {
      const front = line(a, 38.2, b, 38.2, 0, 1);
      const end = clay.steps(front, { front: 1.4, rows: 9, depth: 0.8, rise: 0.45, step: 0xaaa497, side: LIME });
      // cobogó no alto da parede de trás
      clay.sweep(front, [[end.d + 1, 0], [end.d + 1, 6.1], [end.d + 1, 6.9]], (i, k) => (k === 1 && i % 2 ? 0x4d4a44 : LIME));
      canopy(clay, front, 7, 7.7, roof, 0xd9d4c8);
    }
    // a sede de dois andares na esquina
    clay.house(52, 41.5, 21, 11, 6.2, LIME, 0x6b5346);
    for (const y of [1.1, 4.1]) for (let i = 0; i < 6; i++) clay.box(44.5 + i * 3, y, 47.05, 1.3, 1.2, 0.12, 0x4a4f52);
    clay.steps(line(55.5, 14, 55.5, 33, 1, 0), { front: 0.4, rows: 5, depth: 0.8, rise: 0.4, step: 0xa39c8e, side: 0xa39c8e });
    // o placar branco atrás dos degraus, e a casinha
    for (const x of [5, 13]) clay.bar([x, 0, -47], [x, 4, -47], 0.4, WOOD);
    clay.box(9, 3, -47, 11, 4.4, 0.5, 0xf2efe6);
    clay.box(-57, 0, -7, 5, 2.6, 4, LIME, 0, 0xb8b0a2);
  }

  // as casas do bairro, só para dar a escala
  const roofs = [TILE, 0xb0532f, 0x8a5a44, 0xa04a30];
  const street = covered ? 9 : 5;
  for (let i = 0; i < street; i++) clay.house(-60 + i * (120 / (street - 1)), 66 + chance(i + 40) * 3, 9 + chance(i) * 4, 8, 3 + chance(i + 0.3) * 2.4, [0xe9e2d2, 0xd9cdb8, 0xdfe3de][i % 3], roofs[i % 4], (chance(i + 9) - 0.5) * 0.2);

  if (!lit) return [];
  const poles: V3[] = [];
  for (const z of [-37, 37]) for (const x of [-39, -13, 13, 39]) poles.push([x, 14, z]);
  for (const at of poles) {
    clay.pole(at[0], at[2], 0, 14.4, 0.22, 0.14, 0x6d5a45, 6);
    lampHead(clay, lamps, at, 4, 1, 0.62);
  }
  return poles.filter((_, i) => i % 3 !== 1).slice(0, 4).map((at) => ({ at, toward: [at[0] * 0.5, 0, 0] }));
}

/** Cobertura de duas águas sobre postes com mão-francesa. */
function canopy(clay: Clay, front: Spot[], low: number, high: number, roof: Hex, post: Hex = WOOD) {
  clay.slab(front, [[-0.8, low], [3.6, high], [8.6, low], [8.6, low - 0.25], [3.6, high - 0.25], [-0.8, low - 0.25]], (i, k) => (k < 2 && i % 4 === 0 ? 0xaaa394 : roof), roof);
  for (let i = 1; i < front.length; i += 5) {
    const [x, z] = [front[i].x, front[i].z - 0.3];
    clay.bar([x, 0, z], [x, low, z], 0.26, post);
    for (const s of [-1.5, 1.5]) clay.bar([x, low - 1.7, z], [x + s, low - 0.2, z], 0.16, post);
  }
}

// ——— a maquete

export interface Stadium {
  group: THREE.Group;
  /** Acende ou apaga os refletores. */
  night: (on: boolean) => void;
}

/** De que distância a maquete inteira cabe na tela. */
export const farOf = (model: StadiumModel | ArenaSpec) => (model === 'ressacada' ? 300 : model === 'adolfo-konder' ? 232 : Math.max(...spanOf(model)) * 2.55);

export function createStadium(model: StadiumModel | ArenaSpec, year: number): Stadium {
  const group = new THREE.Group();
  const clay = new Clay();
  const lamps: V3[] = [];
  const spec = typeof model === 'string' ? null : model;
  const modern = model === 'ressacada' || !!spec;
  const lights = spec ? arena(clay, spec, lamps) : modern ? ressacada(clay, year, lamps) : adolfoKonder(clay, year, lamps);
  if (modern) goals(clay, spec ? spec.field[0] / 2 : undefined);

  // a base da maquete
  const [w, d, cz] = spec ? [...spanOf(spec).map((v) => v * 2), 0] : modern ? [216, 178, 0] : [152, 148, 4];
  const lot: Hex = spec ? (spec.around === 'green' ? 0x8f9a72 : 0xa3a19b) : modern ? (year >= 2010 ? 0x9b9a95 : 0xb7a88c) : 0xa79a83;
  clay.box(0, -4, cz, w, 4, d, 0x2f3437, 0, lot);
  if (spec) {
    if (spec.track) {
      const oval = join(line(42, 46, -42, 46, 0, 1), arc(-42, 0, 46, Math.PI / 2, Math.PI * 1.5, 30), line(-42, -46, 42, -46, 0, -1), arc(42, 0, 46, -Math.PI / 2, Math.PI / 2, 30));
      clay.sweep(oval, [[-46, 0.03], [-9.8, 0.03]], 0x5c8a3f);
      clay.sweep(oval, [[-9.8, 0.05], [0, 0.05]], 0xb0523c);
      for (let k = 1; k < 8; k++) clay.sweep(oval, [[-9.8 + k * 1.22, 0.07], [-9.7 + k * 1.22, 0.07]], 0xf1e7dc);
    } else clay.box(0, 0, 0, spec.oval ? 130 : 116, 0.04, spec.oval ? 86 : 80, 0x5c8a3f);
  } else if (modern) {
    // grama entre o campo e a mureta
    clay.box(0, 0, 0, 128, 0.04, 84, 0x5c8a3f);
  } else {
    clay.box(0, 0, -7, 127, 0.03, 109, year >= 1983 ? 0x9c8a5c : 0x86884f);
    clay.box(0, 0, 54.5, w, 0.03, 10, 0x8b867c);
  }
  const body = clay.mesh(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88, side: THREE.DoubleSide }));
  const grass = modern ? pitch(year < 2006 ? 0.28 : 0, year >= 2006, year >= 2023 ? ['#4f9a3a', '#62ad47'] : ['#558f3d', '#639c47']) : pitch(year >= 1980 ? 0.8 : 0.45, false, ['#6f8a42', '#6f8a42'], year < 1983);
  if (spec) grass.scale.set(spec.field[0] / PITCH[0], 1, spec.field[1] / PITCH[1]);
  group.add(body, grass);

  const glass = new THREE.MeshBasicMaterial({ color: 0xdfe5e8 });
  if (lamps.length) {
    const bulbs = new THREE.InstancedMesh(new THREE.SphereGeometry(modern ? 0.42 : 0.24, 8, 6), glass, lamps.length);
    lamps.forEach((at, i) => bulbs.setMatrixAt(i, new THREE.Matrix4().setPosition(...at)));
    group.add(bulbs);
  }
  const beams = lights.map(({ at, toward }) => {
    const beam = new THREE.SpotLight(0xf2f6ff, 0, 0, modern ? 0.95 : 1.15, 0.7, 1.6);
    beam.position.set(...at);
    beam.target.position.set(...toward);
    group.add(beam, beam.target);
    return beam;
  });
  return {
    group,
    night(on) {
      const power = modern ? 2600 : 1000;
      for (const beam of beams) beam.intensity = on ? power : 0;
      glass.color.set(on ? 0xffffff : 0xdfe5e8).multiplyScalar(on ? 4 : 1);
    },
  };
}
