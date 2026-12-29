import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { cupModel, type CupModel, type Win } from '@/utils/cups';

type Point = [number, number];
type Part = [THREE.Material, THREE.BufferGeometry];
type Kit = ReturnType<typeof createCupKit>;

/** Estúdio escuro com painéis de luz: é o contraste entre eles que faz o metal parecer metal. */
export function cupStudio(renderer: THREE.WebGLRenderer): THREE.WebGLRenderTarget {
  const scene = new THREE.Scene();
  const box = new THREE.BoxGeometry(1, 1, 1);
  const panel = (color: number, power: number, size: [number, number, number], at: [number, number, number], side: THREE.Side = THREE.FrontSide) => {
    const mesh = new THREE.Mesh(box, new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(power), side }));
    mesh.scale.set(...size);
    mesh.position.set(...at);
    scene.add(mesh);
  };
  panel(0xa89c8e, 0.95, [20, 14, 20], [0, 2, 0], THREE.BackSide);
  panel(0x5a3d28, 0.5, [19, 0.2, 19], [0, -4.8, 0]);
  panel(0xfff3e2, 9, [7, 0.2, 5], [0, 8.6, 1]);
  panel(0xfff6ea, 7, [0.2, 9, 3], [-9.4, 2, 4]);
  panel(0xffffff, 5, [0.2, 8, 2], [9.4, 2, 2]);
  panel(0xfff6ea, 4, [2.2, 7, 0.2], [4.5, 2, 9.4]);
  panel(0xffffff, 1.9, [5, 9, 0.2], [-4, 2, 9.4]);
  panel(0x14100d, 1, [1.6, 9, 0.2], [0.4, 1, 9.3]);
  panel(0xfff3e2, 3, [5, 5, 0.2], [0, 3, -9.4]);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const target = pmrem.fromScene(scene, 0.015);
  pmrem.dispose();
  scene.traverse((o) => o instanceof THREE.Mesh && o.material.dispose());
  box.dispose();
  return target;
}

/** Os materiais, um conjunto por cena. */
export function createCupKit(envMap: THREE.Texture) {
  const make = (color: number, metalness: number, roughness: number, extra?: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial({ color, metalness, roughness, envMap, ...extra });
  return {
    gold: make(0xf3c257, 1, 0.16),
    satinGold: make(0xd9a441, 1, 0.42),
    silver: make(0xe6e9ec, 1, 0.13),
    satin: make(0xb9bec3, 1, 0.4),
    black: make(0x0b0b0d, 0, 0.34),
    matte: make(0x17181a, 0.05, 0.6),
    wood: make(0x9a4f24, 0, 0.36),
    white: make(0xf1f1ee, 0, 0.4),
    red: make(0xc3141c, 0, 0.45, { side: THREE.DoubleSide }),
    green: make(0x0a7040, 0, 0.45, { side: THREE.DoubleSide }),
  };
}
/** Acompanha as luzes da sala. */
export function dimCups(kit: Kit, power: number) {
  for (const material of Object.values(kit)) material.envMapIntensity = power;
}

// ——— peças

/** Facetas retas, sem suavizar as quinas. */
function flat(geometry: THREE.BufferGeometry) {
  const plain = geometry.index ? geometry.toNonIndexed() : geometry;
  if (plain !== geometry) geometry.dispose();
  plain.computeVertexNormals();
  return plain;
}
const box = (w: number, h: number, d: number, x: number, y: number, z: number) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
/** Tronco de `n` lados com uma face virada pra frente. */
const prism = (n: number, bottom: number, top: number, from: number, to: number) => flat(new THREE.CylinderGeometry(top, bottom, to - from, n).rotateY(Math.PI / n).translate(0, (from + to) / 2, 0));
/** Contorno girado; `soft` arredonda a linha entre os pontos. */
function turn(points: Point[], soft = false, segments = 72) {
  const path = points.map(([x, y]) => new THREE.Vector2(x, y));
  return new THREE.LatheGeometry(soft ? new THREE.SplineCurve(path).getPoints(path.length * 9) : path, segments);
}
const tube = (points: [number, number, number][], radius: number, steps = 48) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p))), steps, radius, 12);
const mirror = (make: (side: 1 | -1) => THREE.BufferGeometry[]) => [...make(1), ...make(-1)];
/** Chapa recortada: uma linha com largura que varia, extrudada. */
function strap(line: Point[], width: (t: number) => number, depth: number, side: number) {
  const curve = new THREE.SplineCurve(line.map(([x, y]) => new THREE.Vector2(x, y)));
  const edge = (sign: number) =>
    Array.from({ length: 41 }, (_, i) => {
      const at = curve.getPoint(i / 40), way = curve.getTangent(i / 40), half = (width(i / 40) / 2) * sign;
      return new THREE.Vector2(side * (at.x - way.y * half), at.y + way.x * half);
    });
  const shape = new THREE.Shape([...edge(1), ...edge(-1).reverse()]);
  return new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelSize: 0.004, bevelThickness: 0.004, bevelSegments: 2, curveSegments: 1 }).translate(0, 0, -depth / 2);
}
function star(radius: number, depth: number, at: [number, number, number]) {
  const points = Array.from({ length: 10 }, (_, i) => {
    const r = i % 2 ? radius * 0.42 : radius, a = (i * Math.PI) / 5;
    return new THREE.Vector2(Math.sin(a) * r, Math.cos(a) * r);
  });
  return new THREE.ExtrudeGeometry(new THREE.Shape(points), { depth, bevelEnabled: true, bevelSize: radius * 0.08, bevelThickness: depth * 0.4, bevelSegments: 2 }).translate(at[0], at[1], at[2] - depth / 2);
}

/** Letreiro gravado. Sem `back`, só as letras aparecem. */
function lettering(kit: Kit, lines: string[], width: number, height: number, ink: string, back?: string, repeat = 1) {
  const canvas = document.createElement('canvas');
  canvas.width = width / height > 12 ? 4096 : 1024;
  canvas.height = Math.round((canvas.width * height) / width);
  const c = canvas.getContext('2d')!;
  if (back) {
    c.fillStyle = back;
    c.fillRect(0, 0, canvas.width, canvas.height);
  }
  c.fillStyle = ink;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  const cell = canvas.width / repeat, row = canvas.height / (lines.length + 0.35);
  lines.forEach((line, i) => {
    let size = row * 0.86;
    c.font = `700 ${size}px "Arial Narrow", Arial, sans-serif`;
    size *= Math.min(1, (cell * 0.88) / c.measureText(line).width);
    c.font = `700 ${size}px "Arial Narrow", Arial, sans-serif`;
    for (let k = 0; k < repeat; k++) c.fillText(line, cell * (k + 0.5), row * (i + 0.72));
  });
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  const metal = back ? kit.satinGold : kit.gold;
  return new THREE.MeshStandardMaterial({ map, transparent: !back, metalness: back ? 0.35 : 0.2, roughness: 0.4, envMap: metal.envMap, polygonOffset: true, polygonOffsetFactor: -2 });
}
const plate = (w: number, h: number, y: number, z: number, lean = 0) => new THREE.PlaneGeometry(w, h).rotateX(-lean).translate(0, y, z);

/** Gomos: o raio sobe e desce em volta, mais forte no meio da altura. */
function flute(g: THREE.BufferGeometry, from: number, to: number, count: number, depth: number) {
  const p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const [x, z] = [p.getX(i), p.getZ(i)];
    const swell = 1 + depth * Math.abs(Math.cos((Math.atan2(x, z) * count) / 2)) * Math.sin(Math.PI * Math.min(1, Math.max(0, (p.getY(i) - from) / (to - from))));
    p.setX(i, x * swell);
    p.setZ(i, z * swell);
  }
  g.computeVertexNormals();
  return g;
}

// ——— as taças, com um de altura e o pé no zero

type Build = (kit: Kit, win: Win) => Part[];

/** Série C de 1998: prata, folhas de acanto em relevo, tampa de sino e o jogador no alto. */
const urn: Build = (k) => {
  const side = new THREE.SplineCurve(([[0.024, 0.348], [0.05, 0.36], [0.088, 0.395], [0.108, 0.45], [0.114, 0.52], [0.115, 0.6], [0.121, 0.655], [0.138, 0.69]] as Point[]).map(([x, y]) => new THREE.Vector2(x, y))).getPoints(70);
  const radius = (y: number) => side.reduce((a, b) => (Math.abs(b.y - y) < Math.abs(a.y - y) ? b : a)).x;
  const lean = (y: number) => Math.atan2(radius(y + 0.012) - radius(y - 0.012), 0.024);
  const parts: Part[] = [
    [k.black, turn([[0, 0], [0.108, 0], [0.108, 0.018], [0.1, 0.022]])],
    [k.satin, turn([[0.1, 0.022], [0.084, 0.165]])],
    [k.black, turn([[0.084, 0.165], [0.096, 0.17], [0.098, 0.186], [0.09, 0.192], [0, 0.193]])],
    [k.silver, turn([[0.084, 0.193], [0.086, 0.2], [0.08, 0.207]])],
    [k.silver, flute(turn([[0.08, 0.207], [0.07, 0.218], [0.046, 0.24], [0.028, 0.272], [0.022, 0.305], [0.024, 0.32]], true, 200), 0.2, 0.33, 20, 0.12)],
    [k.silver, turn([[0.024, 0.318], [0.033, 0.322], [0.035, 0.333], [0.033, 0.344], [0.024, 0.349]], true)],
    [k.silver, new THREE.LatheGeometry([...side, new THREE.Vector2(0.148, 0.697), new THREE.Vector2(0.151, 0.702), new THREE.Vector2(0.146, 0.707), new THREE.Vector2(0.1, 0.706)], 96)],
    [k.satin, turn([[0.104, 0.705], [0.09, 0.722], [0.071, 0.745], [0.058, 0.775], [0.051, 0.805], [0.046, 0.822], [0.036, 0.831], [0, 0.834]], true)],
    [k.silver, turn([[0.03, 0.83], [0.032, 0.838], [0.026, 0.845], [0, 0.846]])],
  ];
  // as folhas: um talo e lóbulos que abrem para os lados
  const onto = (angle: number, y: number, tilt: number, long: number, wide: number, out = 0) =>
    [k.silver, new THREE.SphereGeometry(1, 10, 8).scale(wide, long, 0.0055).rotateZ(tilt).rotateX(lean(y)).translate(0, y, radius(y) + 0.001 + out).rotateY(angle)] as Part;
  for (let leaf = 0; leaf < 6; leaf++) {
    const middle = (leaf * Math.PI) / 3;
    for (let i = 0; i < 9; i++) {
      const y = 0.378 + i * 0.0235, open = Math.sin(Math.PI * Math.min(1, (i + 2.2) / 10.5));
      parts.push(onto(middle, y, 0, 0.017, 0.0045, 0.004), onto(middle, y, 0, 0.022, 0.024 * open + 0.002, -0.002));
      for (const s of [1, -1]) {
        parts.push(onto(middle + (s * 0.018 * open) / radius(y), y + 0.006, -s * 0.42, 0.022 * open + 0.004, 0.0085, 0.0015));
        if (i < 7) parts.push(onto(middle + (s * 0.037 * open) / radius(y), y + 0.01, -s * 0.62, 0.02 * open + 0.003, 0.0095));
      }
    }
  }
  // cinta trabalhada na barra do sino
  for (let i = 0; i < 26; i++) parts.push([k.satin, new THREE.TorusGeometry(0.0075, 0.0024, 6, 14).rotateX(-0.85).translate(0, 0.733, 0.082).rotateY((i * Math.PI) / 13)]);
  for (const g of mirror((s) => {
    const at = (points: Point[]) => points.map(([x, y]): [number, number, number] => [s * x, y, 0]);
    const ball = (x: number, y: number, r: number) => new THREE.SphereGeometry(r, 14, 10).translate(s * x, y, 0);
    return [
      tube(at([[0.13, 0.672], [0.16, 0.676], [0.176, 0.7], [0.172, 0.73], [0.184, 0.752], [0.212, 0.73], [0.232, 0.665], [0.219, 0.595], [0.18, 0.543], [0.15, 0.515], [0.137, 0.47], [0.126, 0.43], [0.104, 0.425]]), 0.0075, 90),
      tube(at([[0.18, 0.543], [0.166, 0.528], [0.172, 0.515], [0.184, 0.522], [0.18, 0.532]]), 0.005, 24),
      tube(at([[0.126, 0.43], [0.13, 0.41], [0.144, 0.412], [0.143, 0.425], [0.134, 0.424]]), 0.0045, 24),
      ball(0.184, 0.76, 0.012), ball(0.172, 0.728, 0.011), ball(0.166, 0.69, 0.012), ball(0.148, 0.674, 0.011), ball(0.158, 0.522, 0.012), ball(0.128, 0.445, 0.009),
    ];
  })) parts.push([k.silver, g]);
  // o jogador, no meio do chute
  const limb = (a: [number, number, number], b: [number, number, number], r: number) => {
    const [from, to] = [new THREE.Vector3(...a), new THREE.Vector3(...b)];
    const g = new THREE.CapsuleGeometry(r, from.distanceTo(to), 5, 12);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), to.clone().sub(from).normalize()));
    return g.translate(...from.add(to).multiplyScalar(0.5).toArray());
  };
  parts.push(
    [k.satin, limb([-0.012, 0.848, -0.004], [-0.009, 0.884, 0.004], 0.0062)], [k.satin, limb([-0.009, 0.884, 0.004], [-0.004, 0.921, 0], 0.0085)],
    [k.satin, limb([0.046, 0.868, 0.012], [0.03, 0.897, 0.012], 0.0058)], [k.satin, limb([0.03, 0.897, 0.012], [0.004, 0.921, 0.002], 0.0085)],
    [k.satin, limb([-0.002, 0.924, 0], [-0.007, 0.957, 0], 0.013)], [k.satin, limb([-0.017, 0.962, 0], [0.003, 0.962, 0], 0.0085)],
    [k.satin, limb([-0.019, 0.962, 0], [-0.031, 0.935, -0.004], 0.005)], [k.satin, limb([-0.031, 0.935, -0.004], [-0.034, 0.91, 0.004], 0.0042)],
    [k.satin, limb([0.006, 0.962, 0], [0.024, 0.943, 0.006], 0.005)], [k.satin, limb([0.024, 0.943, 0.006], [0.046, 0.931, 0.012], 0.0042)],
    [k.satin, limb([-0.007, 0.97, 0], [-0.007, 0.978, 0], 0.005)], [k.satin, new THREE.SphereGeometry(0.0105, 18, 14).scale(0.9, 1.12, 1).translate(-0.006, 0.988, 0.001)],
    [k.satin, limb([-0.014, 0.847, -0.002], [-0.006, 0.847, 0.008], 0.0045)], [k.satin, limb([0.046, 0.868, 0.012], [0.054, 0.871, 0.018], 0.0045)],
    [k.satin, new THREE.SphereGeometry(0.0095, 18, 14).translate(0.018, 0.855, 0.016)]
  );
  parts.push([lettering(k, ['CAMPEÃO BRASILEIRO', 'SÉRIE C 1998'], 0.13, 0.06, '#1d1f21', '#e4c987'), new THREE.CylinderGeometry(0.0915, 0.098, 0.06, 24, 1, true, -0.68, 1.36).translate(0, 0.092, 0)]);
  return parts;
};

/** 2012: a fachada da Federação Catarinense, com o medalhão no alto. */
const facade: Build = (k) => {
  const parts: Part[] = [
    [k.black, box(1.08, 0.13, 0.36, 0, 0.065, 0)],
    [k.gold, box(1.0, 0.05, 0.3, 0, 0.155, 0)],
    [k.satin, box(0.5, 0.42, 0.14, -0.23, 0.39, 0)],
    [k.satin, box(0.46, 0.55, 0.18, 0.25, 0.455, 0)],
    [k.gold, box(0.07, 0.56, 0.05, 0.045, 0.46, 0.1)],
    [k.gold, box(0.07, 0.56, 0.05, 0.455, 0.46, 0.1)],
    [k.gold, box(0.48, 0.08, 0.05, 0.25, 0.7, 0.1)],
    [k.silver, box(0.56, 0.05, 0.22, 0.24, 0.765, 0)],
    [k.silver, box(0.5, 0.035, 0.18, -0.24, 0.615, 0)],
    [k.black, box(0.14, 0.15, 0.02, -0.14, 0.27, 0.07)],
    [k.silver, box(0.17, 0.02, 0.05, -0.14, 0.355, 0.08)],
    [k.silver, new THREE.CylinderGeometry(0.115, 0.115, 0.05, 48).rotateX(Math.PI / 2).translate(-0.05, 0.8, 0.09)],
    [k.gold, new THREE.TorusGeometry(0.105, 0.014, 10, 48).translate(-0.05, 0.8, 0.12)],
    [k.gold, star(0.06, 0.012, [-0.05, 0.8, 0.125])],
    [lettering(k, ['CATARINENSE 2012'], 0.4, 0.045, '#2b2b2b', '#dcdfe2'), plate(0.4, 0.045, 0.765, 0.112).translate(0.3, 0, 0)],
    [lettering(k, ['CAMPEÃO'], 0.3, 0.085, '#1a1409', '#d9ab4b'), plate(0.3, 0.085, 0.065, 0.182)],
  ];
  for (const x of [0.17, 0.33]) for (const y of [0.35, 0.54]) parts.push([k.black, box(0.1, 0.11, 0.02, x, y, 0.09)], [k.silver, box(0.1, 0.008, 0.024, x, y, 0.09)]);
  for (let i = 1; i < 9; i++) parts.push([k.matte, box(0.003, 0.4, 0.004, -0.48 + i * 0.055, 0.39, 0.07)]);
  for (let i = 1; i < 7; i++) parts.push([k.matte, box(0.5, 0.003, 0.004, -0.23, 0.2 + i * 0.06, 0.07)]);
  return parts;
};

/** 2019: hastes espelhadas que abrem até a bola, sobre madeira com frisos nas cores de Santa Catarina. */
const rods: Build = (k) => {
  const parts: Part[] = [];
  const at = (y: number) => 0.262 - y * 0.2;
  ([[k.black, 0, 0.085], [k.wood, 0.085, 0.115], [k.white, 0.115, 0.135], [k.wood, 0.135, 0.17], [k.green, 0.17, 0.19], [k.wood, 0.19, 0.225], [k.red, 0.225, 0.25], [k.black, 0.25, 0.285]] as const).forEach(([m, a, b], i) =>
    parts.push([m, prism(8, i ? at(a) : 0.29, i ? at(b) : 0.28, a, b)])
  );
  const blade = (angle: number, from: Point, to: Point, low: number, high: number) => {
    const g = new THREE.CylinderGeometry(high, low, 1, 4, 1).rotateY(Math.PI / 4).scale(1, 1, 0.1);
    const [dx, dy] = [to[0] - from[0], to[1] - from[1]];
    return flat(g.scale(1, Math.hypot(dx, dy), 1).rotateX(Math.atan2(dx, dy)).translate(0, (from[1] + to[1]) / 2, (from[0] + to[0]) / 2).rotateY(angle));
  };
  for (let i = 0; i < 10; i++) parts.push([k.gold, blade((i * Math.PI) / 5, [0.04, 0.28], [0.245, 0.965], 0.02, 0.094)]);
  for (let i = 0; i < 5; i++) parts.push([k.satinGold, blade((i * Math.PI * 2) / 5 + 0.3, [0.06, 0.28], [0.2, 0.56], 0.03, 0.055)]);
  parts.push([k.gold, turn([[0, 0.27], [0.09, 0.285], [0.07, 0.31], [0.045, 0.4], [0.03, 0.5], [0, 0.52]], true, 40)]);
  parts.push([k.gold, prism(10, 0.258, 0.262, 0.957, 0.98)], [k.white, turn([[0.24, 0.98], [0.2, 0.985], [0.16, 0.996], [0.08, 1.004], [0, 1.006]])]);
  parts.push([k.black, new THREE.CylinderGeometry(0.045, 0.045, 0.006, 5).translate(0, 1.005, 0)]);
  for (let i = 0; i < 5; i++) parts.push([k.black, new THREE.CylinderGeometry(0.03, 0.03, 0.006, 5).translate(0, 0.992, 0.15).rotateY((i * Math.PI * 2) / 5 + Math.PI / 5)]);
  const lean = Math.atan(0.2);
  parts.push([k.gold, new THREE.BoxGeometry(0.17, 0.15, 0.008).rotateX(-lean).translate(0, 0.18, 0.215)]);
  parts.push([lettering(k, ['CATARINENSE', '2019', 'CAMPEÃO'], 0.155, 0.135, '#f0c65c', '#0d0d0f'), plate(0.155, 0.135, 0.181, 0.2205, lean)]);
  return parts;
};

/** 2021, taça Salézio Kindermann: prata facetada, letreiro no aro, alças altas e fitas. */
const facets: Build = (k) => {
  const parts: Part[] = [];
  const N = 10;
  const body = flat(new THREE.LatheGeometry(new THREE.SplineCurve([[0.115, 0.33], [0.118, 0.42], [0.15, 0.56], [0.205, 0.7], [0.245, 0.8]].map(([x, y]) => new THREE.Vector2(x, y))).getPoints(10), N).rotateY(Math.PI / N));
  // uma faceta polida, outra fosca
  const size = 10 * 2 * 3;
  const pick = (odd: number) => {
    const g = new THREE.BufferGeometry();
    for (const name of ['position', 'normal', 'uv']) {
      const { array, itemSize } = body.getAttribute(name);
      const out: number[] = [];
      for (let s = odd; s < N; s += 2) out.push(...array.slice(s * size * itemSize, (s + 1) * size * itemSize));
      g.setAttribute(name, new THREE.Float32BufferAttribute(out, itemSize));
    }
    return g;
  };
  parts.push([k.silver, pick(0)], [k.satin, pick(1)]);
  parts.push([k.silver, turn([[0.23, 0.79], [0.262, 0.79], [0.266, 0.8], [0.258, 0.806], [0.258, 0.866], [0.268, 0.87], [0.266, 0.888], [0.25, 0.892], [0.244, 0.88], [0.22, 0.7], [0, 0.45]])]);
  parts.push([lettering(k, ['CAMPEONATO CATARINENSE SÉRIE A 2021'], 1.62, 0.058, '#f4f6f7', '#101113', 2), new THREE.CylinderGeometry(0.26, 0.26, 0.058, 72, 1, true).translate(0, 0.836, 0)]);
  for (let i = 0; i < N; i++) parts.push([k.silver, new THREE.SphereGeometry(0.007, 10, 8).translate(0, 0.775, 0.236).rotateY((i * Math.PI * 2) / N)]);
  // a base em andares
  parts.push([k.satin, prism(8, 0.3, 0.296, 0, 0.012)], [k.black, prism(8, 0.292, 0.255, 0.012, 0.085)], [k.satin, prism(8, 0.268, 0.268, 0.085, 0.108)], [k.silver, prism(8, 0.245, 0.24, 0.108, 0.125)]);
  parts.push([k.satin, prism(8, 0.205, 0.205, 0.125, 0.215)], [k.silver, prism(8, 0.232, 0.24, 0.215, 0.236)], [k.satin, prism(8, 0.215, 0.2, 0.236, 0.262)], [k.silver, prism(8, 0.17, 0.165, 0.262, 0.295)], [k.satin, prism(10, 0.142, 0.135, 0.295, 0.335)]);
  const face = Math.cos(Math.PI / 8);
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    parts.push([i % 2 ? k.silver : k.black, box(0.115, 0.066, 0.006, 0, 0.17, 0.205 * face + 0.002).rotateY(a)]);
    parts.push([k.silver, new THREE.CylinderGeometry(0.011, 0.011, 0.09, 12).translate(0, 0.17, 0.212).rotateY(a + Math.PI / 8)]);
    for (const [r, y] of [[0.292, 0.012], [0.255, 0.085]]) parts.push([k.silver, new THREE.CylinderGeometry(0.004, 0.004, 2 * r * Math.sin(Math.PI / 8), 6).rotateZ(Math.PI / 2).translate(0, y, r * face).rotateY(a)]);
  }
  for (const g of mirror((s) => [
    strap([[0.135, 0.345], [0.165, 0.42], [0.235, 0.57], [0.3, 0.72], [0.325, 0.85], [0.33, 0.93]], (t) => 0.034 + 0.02 * t, 0.034, s),
    new THREE.TorusGeometry(0.037, 0.016, 12, 32).translate(s * 0.335, 0.955, 0),
    new THREE.SphereGeometry(0.02, 16, 12).translate(s * 0.29, 0.935, 0),
  ])) parts.push([k.silver, g]);
  // as fitas, verde de um lado e vermelha do outro
  const ribbon = (s: number, sway: number, long: number) => {
    const g = new THREE.PlaneGeometry(0.04, long, 1, 30).translate(0, -long / 2, 0);
    const p = g.getAttribute('position');
    for (let i = 0; i < p.count; i++) {
      const down = -p.getY(i);
      p.setXYZ(i, s * (0.335 - down * sway) + p.getX(i) * (1 - down * 0.4), 0.94 + p.getY(i), 0.035 + Math.sin(down * 13 + sway * 20) * 0.014 + p.getX(i) * Math.sin(down * 9) * 0.9);
    }
    g.computeVertexNormals();
    return g;
  };
  for (const [m, s] of [[k.red, 1], [k.green, -1]] as const) parts.push([m, ribbon(s, 0.12, 0.44)], [m, ribbon(s, -0.06, 0.36)], [m, new THREE.TorusGeometry(0.03, 0.012, 8, 20).rotateY(Math.PI / 2).translate(s * 0.335, 0.93, 0)]);
  return parts;
};

/** 2025: cone dourado alto, com duas tranças subindo do pé. */
const cone: Build = (k) => {
  const outer: Point[] = [[0.036, 0.285], [0.062, 0.33], [0.112, 0.45], [0.165, 0.6], [0.208, 0.76], [0.232, 0.9], [0.24, 1]];
  const shell = new THREE.SplineCurve(outer.map(([x, y]) => new THREE.Vector2(x, y)));
  const parts: Part[] = [
    [k.gold, turn([[0, 0], [0.262, 0], [0.268, 0.01], [0.262, 0.022], [0.235, 0.05], [0.2, 0.1], [0.178, 0.13], [0.172, 0.142]])],
    [k.satinGold, turn([[0.172, 0.142], [0.15, 0.15], [0.12, 0.176], [0.085, 0.198], [0.05, 0.212], [0.036, 0.25], [0.036, 0.285]], true)],
    [k.gold, new THREE.LatheGeometry([...shell.getPoints(60), new THREE.Vector2(0.236, 1.004), new THREE.Vector2(0.23, 1), ...shell.getPoints(30).reverse().map((p) => new THREE.Vector2(Math.max(0, p.x - 0.01), p.y))], 96)],
    [lettering(k, ['CATARINENSE', '2025'], 0.2, 0.085, 'rgba(92,58,8,.85)'), new THREE.CylinderGeometry(0.2375, 0.2265, 0.09, 24, 1, true, -0.45, 0.9).translate(0, 0.855, 0)],
    [lettering(k, ['CAMPEÃO'], 0.14, 0.05, '#4a3208', '#f0d79a'), plate(0.14, 0.05, 0.078, 0.2235, 0.62)],
  ];
  for (const s of [1, -1]) {
    const line = new THREE.CatmullRomCurve3([[0.168, 0.14], [0.1, 0.2], [0.05, 0.27], [0.078, 0.35], [0.128, 0.46], [0.178, 0.6], [0.217, 0.75]].map(([x, y]) => new THREE.Vector3(s * x, y, 0)));
    parts.push([k.gold, new THREE.TubeGeometry(line, 60, 0.012, 10)]);
    for (let i = 0; i < 44; i++) {
      const t = i / 43, p = line.getPoint(t), w = line.getTangent(t), r = 0.021 * (1 - 0.55 * t);
      parts.push([k.gold, new THREE.TorusGeometry(r * 0.75, r * 0.5, 7, 14).rotateX(Math.PI / 2 + (i % 2 ? 0.45 : -0.45)).rotateZ(Math.atan2(-w.x, w.y)).translate(p.x, p.y, p.z)]);
    }
  }
  return parts;
};

/** Copa Sul-Sudeste: lâmina espelhada com frisos e estrela, bordas douradas, base preta. */
const blade: Build = (k) => {
  const slab = (grow: number, depth: number, z: number) => {
    const shape = new THREE.Shape();
    shape.moveTo(-0.125 - grow, 0.22);
    shape.lineTo(0.125 + grow, 0.22);
    shape.quadraticCurveTo(0.15 + grow, 0.6, 0.185 + grow, 0.99 + grow);
    shape.lineTo(-0.175 - grow, 0.88 + grow);
    shape.quadraticCurveTo(-0.15 - grow, 0.55, -0.125 - grow, 0.22);
    return new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelSize: 0.003, bevelThickness: 0.003, bevelSegments: 2, curveSegments: 24 }).translate(0, 0, z - depth / 2);
  };
  const parts: Part[] = [
    [k.matte, box(0.42, 0.17, 0.34, 0, 0.085, 0)],
    [k.matte, box(0.36, 0.075, 0.28, 0, 0.2, 0)],
    [k.satinGold, slab(0.006, 0.1, 0)],
    [k.silver, slab(0, 0.018, 0.058)],
    [k.silver, slab(0, 0.018, -0.058)],
    [lettering(k, ['COPA SUL-SUDESTE'], 0.31, 0.055, '#6d7276', '#e3e6e8'), plate(0.31, 0.055, 0.2, 0.1415)],
  ];
  for (let i = 0; i < 13; i++) {
    const y = 0.262 + i * 0.032;
    parts.push([k.matte, box(0.262 + (y - 0.22) * 0.085, 0.0035, 0.003, 0, y, 0.0705)]);
  }
  // a estrela de linhas compridas
  const long = new THREE.Shape(Array.from({ length: 10 }, (_, i) => {
    const r = i % 2 ? 0.022 : [0.085, 0.12, 0.07, 0.07, 0.12][i / 2], a = (i * Math.PI) / 5;
    return new THREE.Vector2(Math.sin(a) * r, Math.cos(a) * r);
  }));
  parts.push([k.gold, new THREE.ExtrudeGeometry(long, { depth: 0.006, bevelEnabled: true, bevelSize: 0.003, bevelThickness: 0.002, bevelSegments: 1 }).translate(0, 0.785, 0.069)]);
  // ondas gravadas nas laterais
  for (const s of [1, -1]) for (const z of [-0.028, 0, 0.028]) parts.push([k.gold, tube(Array.from({ length: 12 }, (_, i): [number, number, number] => [s * (0.1335 + i * 0.0045 + (s < 0 ? -0.0005 * i : 0)), 0.25 + i * 0.054, z + Math.sin(i * 1.9 + z * 60) * 0.008]), 0.004, 60)]);
  return parts;
};

/** Sem foto: a taça de alças e tampa que enche as salas de troféu, com o nome e o ano na plaquinha. */
const classic: Build = (k, { level, name, year }) => {
  const major = level === 'national' || level === 'regional';
  const golden = level !== 'city' && level !== 'friendly';
  const [metal, soft] = golden ? [k.gold, k.satinGold] : [k.silver, k.satin];
  const top = major ? 0.8 : 1; // a tampa ocupa o resto
  const y = (v: number) => 0.17 + (v * (top - 0.17));
  const parts: Part[] = [
    [k.black, turn([[0, 0], [0.205, 0], [0.21, 0.008], [0.21, 0.03], [0.195, 0.036], [0.19, 0.045], [0.178, 0.15], [0.186, 0.158], [0.186, 0.168], [0, 0.17]])],
    [metal, turn([[0.19, 0.0365], [0.1935, 0.04], [0.19, 0.0445]])],
    [soft, turn([[0.15, y(0)], [0.152, y(0.012)], [0.135, y(0.03)], [0.09, y(0.06)], [0.05, y(0.11)], [0.032, y(0.17)], [0.03, y(0.2)]], true)],
    [metal, turn([[0.03, y(0.2)], [0.052, y(0.215)], [0.056, y(0.235)], [0.03, y(0.255)], [0.034, y(0.275)], [0.06, y(0.29)]], true)],
    [metal, turn([[0.16, y(0.565)], [0.196, y(0.57)], [0.204, y(0.585)], [0.196, y(0.6)], [0.2, y(0.7)], [0.212, y(0.84)], [0.23, y(0.95)], [0.246, y(0.985)], [0.246, y(1)], [0.236, y(1)], [0.205, y(0.84)], [0.185, y(0.6)], [0, y(0.42)]])],
  ];
  // o fundo da copa em gomos
  parts.push([soft, flute(turn([[0.05, y(0.285)], [0.115, y(0.33)], [0.165, y(0.4)], [0.19, y(0.49)], [0.194, y(0.57)]], true, 160), y(0.285), y(0.57), 20, 0.045)]);
  if (golden)
    for (const g of mirror((s) => [
      tube([[0.2, y(0.88), 0], [0.262, y(0.95), 0], [0.325, y(0.9), 0], [0.335, y(0.76), 0], [0.285, y(0.6), 0], [0.225, y(0.5), 0], [0.18, y(0.47), 0]].map(([a, b, c]) => [s * a, b, c]), 0.0125, 64),
      tube([[0.335, y(0.76), 0], [0.35, y(0.7), 0], [0.335, y(0.65), 0], [0.315, y(0.67), 0], [0.32, y(0.7), 0]].map(([a, b, c]) => [s * a, b, c]), 0.008, 32),
      new THREE.SphereGeometry(0.017, 16, 12).translate(s * 0.262, y(0.955), 0),
      new THREE.SphereGeometry(0.012, 16, 12).translate(s * 0.319, y(0.7), 0),
    ])) parts.push([metal, g]);
  if (major) {
    parts.push([metal, turn([[0.24, 0.8], [0.246, 0.806], [0.236, 0.816], [0.2, 0.832], [0.13, 0.852], [0.07, 0.868], [0.035, 0.882], [0.022, 0.895], [0.03, 0.905], [0.018, 0.916], [0, 0.918]], true)]);
    parts.push([metal, level === 'national' ? star(0.046, 0.016, [0, 0.956, 0]) : new THREE.SphereGeometry(0.04, 28, 20).translate(0, 0.952, 0)]);
  }
  const text = lettering(k, [name.toLocaleUpperCase('pt-BR'), ...(year ? [`CAMPEÃO ${year}`] : [])], 0.2, 0.075, '#3c2806', '#ecca7c');
  parts.push([text, new THREE.CylinderGeometry(0.1835, 0.1885, 0.075, 24, 1, true, -0.56, 1.12).translate(0, 0.097, 0)]);
  return parts;
};

const BUILD: Record<CupModel, Build> = {
  'serie-c-1998': urn,
  'catarinense-2012': facade, 'catarinense-2019': rods, 'catarinense-2021': facets, 'catarinense-2025': cone, 'sul-sudeste-2026': blade,
  national: classic, regional: classic, state: classic, city: classic, friendly: classic,
};
/** Altura na prateleira da sala: quanto maior a conquista, maior. */
const TALL: Record<CupModel, number> = {
  'serie-c-1998': 1.95,
  'catarinense-2012': 1.05, 'catarinense-2019': 1.5, 'catarinense-2021': 1.5, 'catarinense-2025': 1.5, 'sul-sudeste-2026': 1.4,
  national: 1.6, regional: 1.5, state: 1.35, city: 1.15, friendly: 1.1,
};

/** Uma peça por material, pra sala não pesar. Quem chama solta tudo junto com a cena. */
export function createCup(win: Win, kit: Kit, scale = TALL[cupModel(win)]): THREE.Group {
  const byMaterial = new Map<THREE.Material, THREE.BufferGeometry[]>();
  for (const [material, geometry] of BUILD[cupModel(win)](kit, win)) {
    const plain = geometry.index ? geometry.toNonIndexed() : geometry;
    byMaterial.set(material, [...(byMaterial.get(material) ?? []), plain]);
  }
  const cup = new THREE.Group();
  for (const [material, list] of byMaterial) {
    const mesh = new THREE.Mesh(mergeGeometries(list), material);
    mesh.castShadow = mesh.receiveShadow = true;
    cup.add(mesh);
  }
  cup.scale.setScalar(scale);
  return cup;
}
