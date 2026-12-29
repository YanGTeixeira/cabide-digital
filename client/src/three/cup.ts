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
  /** Laca e madeira pintada: brilham, mas o tampo não vira espelho da luz do teto. */
  const lacquer = (color: number, roughness: number) => new THREE.MeshPhysicalMaterial({ color, metalness: 0, roughness, envMap, specularIntensity: 0.45 });
  return {
    gold: make(0xf3c257, 1, 0.16),
    satinGold: make(0xd9a441, 1, 0.42),
    silver: make(0xe6e9ec, 1, 0.13),
    satin: make(0xb9bec3, 1, 0.4),
    brass: make(0xf4d46c, 1, 0.13),
    black: lacquer(0x0b0b0d, 0.3),
    matte: lacquer(0x17181a, 0.6),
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

/** O jogador no meio do chute que coroa tanta taça, com o pé em `at` e a altura pedida. */
function player(m: THREE.Material, at: [number, number, number], height: number, turned = 0): Part[] {
  const limb = (a: [number, number, number], b: [number, number, number], r: number) => {
    const [from, to] = [new THREE.Vector3(...a), new THREE.Vector3(...b)];
    const g = new THREE.CapsuleGeometry(r * 1.22, from.distanceTo(to), 5, 12);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), to.clone().sub(from).normalize()));
    return g.translate(...from.add(to).multiplyScalar(0.5).toArray());
  };
  const ball = (x: number, y: number, z: number, r: number) => new THREE.SphereGeometry(r, 18, 14).translate(x, y, z);
  const size = height / 0.158;
  return [
    // pernas, a da frente chutando
    limb([-0.012, 0.008, -0.004], [-0.009, 0.042, 0.004], 0.0062), limb([-0.009, 0.042, 0.004], [-0.004, 0.079, 0], 0.0088),
    limb([0.046, 0.026, 0.012], [0.03, 0.055, 0.012], 0.0058), limb([0.03, 0.055, 0.012], [0.004, 0.079, 0.002], 0.0088),
    limb([-0.014, 0.005, -0.002], [-0.006, 0.005, 0.008], 0.0045), limb([0.046, 0.026, 0.012], [0.054, 0.029, 0.018], 0.0045),
    // calção, tronco e ombros
    new THREE.CylinderGeometry(0.0125, 0.0165, 0.026, 18).scale(1.1, 1, 0.85).translate(-0.001, 0.078, 0.001),
    new THREE.CylinderGeometry(0.0165, 0.0115, 0.04, 18).scale(1, 1, 0.72).rotateZ(0.1).translate(-0.005, 0.105, 0),
    limb([-0.017, 0.12, 0], [0.004, 0.121, 0], 0.0078),
    // braços abertos, para equilibrar
    limb([-0.02, 0.12, 0], [-0.034, 0.096, -0.004], 0.005), limb([-0.034, 0.096, -0.004], [-0.043, 0.072, 0.003], 0.0042),
    limb([0.007, 0.12, 0], [0.026, 0.102, 0.006], 0.005), limb([0.026, 0.102, 0.006], [0.047, 0.091, 0.012], 0.0042),
    ball(-0.044, 0.069, 0.003, 0.0052), ball(0.05, 0.09, 0.013, 0.0052),
    limb([-0.007, 0.128, 0], [-0.007, 0.137, 0], 0.005), ball(-0.006, 0.147, 0.001, 0.0116),
    ball(0.062, 0.012, 0.016, 0.0115),
  ].map((g) => [m, g.scale(size, size, size).rotateY(turned).translate(...at)]);
}
/** Pedra polida, com veios sempre no mesmo lugar. */
function marble(kit: Kit, ground: string, vein: string, veins: number) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 512;
  const c = canvas.getContext('2d')!;
  c.fillStyle = ground;
  c.fillRect(0, 0, 512, 512);
  c.fillStyle = vein;
  let seed = 7;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < veins; i++) {
    let [x, y, r] = [random() * 512, random() * 512, 10 + random() * 26];
    c.globalAlpha = 0.03 + random() * 0.05;
    for (let k = 0; k < 60; k++) {
      c.beginPath();
      for (const across of [-512, 0, 512]) c.arc(x + across, y, r, 0, 7);
      c.fill();
      x += (random() - 0.45) * 13;
      y += (random() - 0.3) * 15;
      r = Math.max(2, r * (0.93 + random() * 0.1));
    }
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  return new THREE.MeshPhysicalMaterial({ map, metalness: 0, roughness: 0.14, envMap: kit.gold.envMap, specularIntensity: 0.6 });
}

// ——— as taças, com um de altura e o pé no zero

type Build = (kit: Kit, win: Win) => Part[];

/** Série C de 1998: prata, folhas de acanto em relevo, tampa de sino e o jogador no alto, sobre um bloco preto de seis lados. */
const urn: Build = (k) => {
  const side = new THREE.SplineCurve(([[0.024, 0.348], [0.05, 0.36], [0.088, 0.395], [0.108, 0.45], [0.114, 0.52], [0.115, 0.6], [0.121, 0.655], [0.138, 0.69]] as Point[]).map(([x, y]) => new THREE.Vector2(x, y))).getPoints(70);
  const radius = (y: number) => side.reduce((a, b) => (Math.abs(b.y - y) < Math.abs(a.y - y) ? b : a)).x;
  const lean = (y: number) => Math.atan2(radius(y + 0.012) - radius(y - 0.012), 0.024);
  const parts: Part[] = [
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
    // a lâmina lisa do meio, e de cada lado lóbulos que abrem e enrolam a ponta
    parts.push(onto(middle, 0.475, 0, 0.098, 0.0125, 0.002), onto(middle, 0.565, 0, 0.022, 0.0095, 0.004));
    for (const s of [1, -1]) {
      const beside = (out: number, y: number, tilt: number, long: number, wide: number, lift = 0) => parts.push(onto(middle + (s * out) / radius(y), y, -s * tilt, long, wide, lift));
      for (let i = 0; i < 5; i++) {
        const y = 0.392 + i * 0.037, w = [0.03, 0.041, 0.042, 0.034, 0.02][i];
        beside(w * 0.32, y, 0.35, 0.026, 0.0085);
        beside(w * 0.5, y + 0.006, 0.55, 0.023, 0.0075, 0.0012);
        beside(w * 0.78, y + 0.013, 0.95, 0.0165, 0.007, 0.0012);
        beside(w * 1.0, y + 0.013, 1.7, 0.0095, 0.006, 0.0022);
        beside(w * 1.04, y + 0.006, 0, 0.0052, 0.0052, 0.0035);
      }
    }
    // entre uma folha e outra, um botão baixo de três pétalas
    const between = middle + Math.PI / 6;
    parts.push(onto(between, 0.43, 0, 0.036, 0.0075, 0.001), onto(between, 0.472, 0, 0.0085, 0.0085, 0.002));
    for (const s of [1, -1]) parts.push(onto(between + (s * 0.011) / radius(0.43), 0.428, -s * 0.4, 0.027, 0.006), onto(between + (s * 0.021) / radius(0.44), 0.446, -s * 1.1, 0.011, 0.005, 0.0015));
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
  parts.push(...player(k.satin, [0.004, 0.845, 0], 0.155));
  // a copa inteira sobe para cima do bloco
  const foot = 0.262, size = (1 - foot) / (1 - 0.193);
  for (const [, g] of parts) g.translate(0, -0.193, 0).scale(size, size, size).translate(0, foot, 0);
  parts.push([k.black, prism(6, 0.182, 0.182, 0, 0.022)], [k.black, prism(6, 0.182, 0.158, 0.022, 0.036)]);
  parts.push([k.black, prism(6, 0.15, 0.15, 0.036, 0.206)], [k.black, prism(6, 0.128, 0.128, 0.206, 0.23)], [k.black, prism(6, 0.128, 0.094, 0.23, foot)]);
  parts.push([k.satinGold, box(0.094, 0.138, 0.004, 0, 0.122, 0.1305)], [lettering(k, ['CBF', 'CAMPEÃO', 'BRASILEIRO', 'SÉRIE C', '1998'], 0.088, 0.132, '#3a2f16', '#e9dcae'), plate(0.088, 0.132, 0.122, 0.1332)]);
  return parts;
};

/** 1975: copo dourado liso, tampa em degraus com o jogador, alças de duas volutas e bloco preto. */
const lidded: Build = (k) => {
  const parts: Part[] = [
    [k.black, prism(4, 0.243, 0.243, 0, 0.026)], [k.black, prism(4, 0.243, 0.182, 0.026, 0.05)], [k.black, prism(4, 0.17, 0.17, 0.05, 0.19)],
    [k.brass, turn([[0, 0.19], [0.099, 0.19], [0.1, 0.197], [0.095, 0.202]])],
    [k.brass, turn([[0.095, 0.202], [0.09, 0.212], [0.084, 0.235], [0.074, 0.262], [0.056, 0.285], [0.042, 0.305], [0.034, 0.34], [0.031, 0.375], [0.031, 0.4]], true)],
    [k.brass, turn([[0.031, 0.4], [0.034, 0.402], [0.0355, 0.43], [0.034, 0.434], [0.026, 0.438]])],
    [k.brass, turn([[0.026, 0.438], [0.044, 0.449], [0.068, 0.48], [0.09, 0.53], [0.104, 0.585], [0.111, 0.63], [0.114, 0.664]], true)],
    [k.brass, turn([[0.114, 0.664], [0.122, 0.667], [0.124, 0.673], [0.121, 0.679], [0.114, 0.682]])],
    [k.brass, turn([[0.114, 0.682], [0.108, 0.695], [0.094, 0.71], [0.082, 0.73], [0.077, 0.755], [0.076, 0.772]], true)],
    [k.brass, turn([[0.076, 0.772], [0.083, 0.775], [0.085, 0.783], [0.081, 0.79], [0.074, 0.793]])],
    [k.brass, turn([[0.074, 0.793], [0.06, 0.813], [0.038, 0.828], [0.022, 0.833], [0.021, 0.845], [0, 0.846]], true)],
    ...player(k.brass, [-0.004, 0.844, 0], 0.156),
  ];
  // as alças: um S grande, trabalhado, e a cauda enrolada embaixo
  for (const s of [1, -1]) {
    const at = (points: Point[]) => points.map(([x, y]): [number, number, number] => [s * x, y, 0]);
    const scrolls: [Point[], number][] = [
      [[[0.112, 0.632], [0.13, 0.645], [0.148, 0.632], [0.166, 0.646], [0.169, 0.672], [0.155, 0.69], [0.15, 0.712], [0.172, 0.727], [0.199, 0.715], [0.211, 0.68], [0.209, 0.625], [0.196, 0.57], [0.174, 0.53], [0.147, 0.512], [0.124, 0.515], [0.098, 0.532]], 0.0085],
      [[[0.15, 0.513], [0.129, 0.492], [0.124, 0.466], [0.134, 0.444], [0.15, 0.449], [0.148, 0.462]], 0.0068],
    ];
    for (const [points, r] of scrolls) {
      parts.push([k.brass, tube(at(points), r, 80)]);
      const line = new THREE.CatmullRomCurve3(at(points).map((p) => new THREE.Vector3(...p)));
      const beads = Math.round(line.getLength() / 0.0062);
      for (let i = 1; i < beads; i++) {
        const p = line.getPointAt(i / beads);
        parts.push([k.brass, new THREE.SphereGeometry(r * (1.12 + 0.3 * Math.abs(Math.sin(i * 0.52))), 10, 8).scale(1, 1, 0.72).translate(p.x, p.y, 0)]);
      }
    }
  }
  parts.push([lettering(k, ['FEDERAÇÃO CATARINENSE DE FUT', 'AO CAMPEÃO ESTADUAL AVAÍ F.C.', '1975'], 0.142, 0.048, '#fff6d8', '#b8860f'), plate(0.142, 0.048, 0.125, 0.1215)]);
  return parts;
};

/** 1997: águia dourada sobre a esfera de mármore, coluna verde-escura e quatro jogadores em volta. */
const eagle: Build = (k) => {
  const stone = marble(k, '#cfdad0', '#2c4038', 46), dark = marble(k, '#0a1310', '#3f6a5c', 9);
  const slab = (w: number, from: number, to: number): Part => [dark, box(w * 2, to - from, w * 2, 0, (from + to) / 2, 0)];
  const parts: Part[] = [
    slab(0.155, 0, 0.022), [dark, prism(4, 0.21, 0.168, 0.022, 0.066)], slab(0.118, 0.066, 0.23), slab(0.138, 0.23, 0.254), slab(0.06, 0.254, 0.516), slab(0.064, 0.516, 0.522),
    [k.gold, turn([[0, 0.522], [0.055, 0.522], [0.057, 0.53], [0.05, 0.536], [0.051, 0.543], [0.041, 0.549], [0.031, 0.556], [0.03, 0.568], [0.036, 0.577], [0.044, 0.584], [0.045, 0.59], [0.036, 0.596]])],
    [stone, new THREE.SphereGeometry(0.104, 64, 48).rotateY(0.6).translate(0, 0.689, 0)],
    [k.matte, new THREE.TorusGeometry(0.1036, 0.0007, 6, 90).rotateX(Math.PI / 2).translate(0, 0.689, 0)],
  ];
  for (const x of [-1, 1]) for (const z of [-1, 1]) parts.push(...player(k.gold, [x * 0.1, 0.254, z * 0.1], 0.108, x < 0 ? 0.5 : 2.2));
  // a roseta na frente do bloco
  for (let i = 0; i < 18; i++) parts.push([k.gold, new THREE.SphereGeometry(1, 8, 6).scale(0.0075, 0.022, 0.005).translate(0, 0.031, 0.121).rotateZ((i * Math.PI) / 9).translate(0, 0.148, 0)]);
  parts.push([k.satinGold, new THREE.CylinderGeometry(0.027, 0.027, 0.008, 36).rotateX(Math.PI / 2).translate(0, 0.148, 0.121)], [k.gold, new THREE.TorusGeometry(0.027, 0.003, 8, 36).translate(0, 0.148, 0.125)], [k.gold, star(0.017, 0.004, [0, 0.147, 0.126])]);
  const lean = Math.atan(0.0297 / 0.044);
  parts.push([lettering(k, ['CAMPEONATO CATARINENSE 1997', 'CAMPEÃO'], 0.15, 0.032, '#3c2806', '#dfb869'), plate(0.15, 0.032, 0.044, 0.1352, lean)]);
  // a águia pousada, de asas erguidas
  const oval = (w: number, h: number, d: number, x: number, y: number, z: number, tilt = 0, nod = 0): Part => [k.gold, new THREE.SphereGeometry(1, 14, 10).scale(w, h, d).rotateX(nod).rotateZ(tilt).translate(x, y, z)];
  parts.push(oval(0.021, 0.04, 0.02, 0, 0.862, 0, 0, -0.18), oval(0.014, 0.02, 0.014, 0, 0.898, 0.006), oval(0.0115, 0.0125, 0.0135, 0, 0.914, 0.012), oval(0.004, 0.0065, 0.009, 0, 0.91, 0.026, 0, 0.5));
  for (let row = 0; row < 6; row++) for (let i = 0; i < 9; i++) parts.push([k.gold, new THREE.SphereGeometry(1, 7, 5).scale(0.0055, 0.0095, 0.0028).translate(0, 0.838 + row * 0.0115, 0.0215 - Math.abs(row - 2) * 0.0012).rotateY(((i + (row % 2) / 2) * Math.PI * 2) / 9)]);
  for (let i = -2; i <= 2; i++) parts.push(oval(0.005, 0.026, 0.0025, i * 0.007, 0.818, -0.024, i * 0.14, 0.35));
  for (const s of [1, -1]) {
    parts.push(oval(0.0095, 0.021, 0.0105, s * 0.013, 0.822, 0.005, s * 0.12));
    for (const a of [-0.6, 0, 0.6]) parts.push([k.gold, new THREE.CapsuleGeometry(0.0034, 0.014, 4, 8).rotateX(1.25).rotateY(a).translate(s * 0.017 + Math.sin(a) * 0.009, 0.796, 0.012 + Math.cos(a) * 0.007)]);
    const bone = new THREE.CatmullRomCurve3([[0.014, 0.882, 0], [0.036, 0.906, -0.004], [0.062, 0.934, -0.006], [0.1, 0.968, -0.004], [0.158, 0.996, 0.004]].map(([x, y, z]) => new THREE.Vector3(s * x, y, z)));
    parts.push([k.gold, new THREE.TubeGeometry(bone, 40, 0.0058, 8)]);
    // três fileiras de penas, da mais comprida para a mais curta
    for (const [count, long, wide, front] of [[17, 0.052, 0.0062, -0.003], [15, 0.034, 0.0058, 0.001], [13, 0.018, 0.0052, 0.0045]])
      for (let i = 0; i < count; i++) {
        const t = (i + 0.4) / count, p = bone.getPointAt(t), size = long * (0.72 + 0.4 * Math.sin(Math.PI * Math.min(1, t * 1.05)));
        const tilt = s * (0.12 + t * 1.12);
        parts.push([k.gold, new THREE.SphereGeometry(1, 8, 8).scale(wide, size / 2, 0.0022).translate(0, -size / 2, 0).rotateZ(tilt).translate(p.x, p.y, p.z + front)]);
      }
  }
  return parts;
};

/** 2012: a fachada da Federação Catarinense, com o medalhão no alto. */
const facade: Build = (k) => {
  const parts: Part[] = [
    [k.black, box(1.08, 0.1, 0.36, 0, 0.05, 0)],
    [k.satinGold, box(1.0, 0.08, 0.3, 0, 0.14, 0)],
    [k.satin, box(0.5, 0.42, 0.14, -0.23, 0.39, 0)],
    [k.satin, box(0.46, 0.55, 0.18, 0.25, 0.455, 0)],
    [k.gold, box(0.085, 0.56, 0.05, 0.05, 0.46, 0.1)],
    [k.gold, box(0.085, 0.56, 0.05, 0.45, 0.46, 0.1)],
    [k.gold, box(0.485, 0.1, 0.05, 0.25, 0.69, 0.1)],
    [k.silver, box(0.545, 0.05, 0.22, 0.25, 0.765, 0)],
    [k.silver, box(0.03, 0.61, 0.22, 0.508, 0.485, 0)],
    [k.satin, box(0.1, 0.075, 0.12, -0.16, 0.665, 0)],
    [k.silver, box(0.5, 0.035, 0.18, -0.24, 0.615, 0)],
    [k.black, box(0.14, 0.15, 0.02, -0.14, 0.27, 0.07)],
    [k.silver, box(0.17, 0.02, 0.05, -0.14, 0.355, 0.08)],
    [k.silver, new THREE.CylinderGeometry(0.115, 0.115, 0.05, 48).rotateX(Math.PI / 2).translate(-0.05, 0.8, 0.09)],
    [k.white, new THREE.TorusGeometry(0.094, 0.016, 10, 48).translate(-0.05, 0.8, 0.112)],
    [k.green, new THREE.CylinderGeometry(0.07, 0.07, 0.012, 48).rotateX(Math.PI / 2).translate(-0.05, 0.8, 0.117)],
    [k.white, new THREE.CylinderGeometry(0.05, 0.05, 0.012, 48).rotateX(Math.PI / 2).translate(-0.05, 0.8, 0.12)],
    ...player(k.red, [-0.056, 0.764, 0.128], 0.07),
    [lettering(k, ['CATARINENSE 2012'], 0.4, 0.045, '#2b2b2b', '#dcdfe2'), plate(0.4, 0.045, 0.765, 0.112).translate(0.3, 0, 0)],
    [lettering(k, ['CAMPEÃO'], 0.3, 0.05, '#e9c877', '#17130c'), plate(0.3, 0.05, 0.14, 0.152)],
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
  ([[k.black, 0, 0.09], [k.white, 0.09, 0.112], [k.wood, 0.112, 0.146], [k.green, 0.146, 0.168], [k.wood, 0.168, 0.206], [k.red, 0.206, 0.226], [k.wood, 0.226, 0.236], [k.black, 0.236, 0.285]] as const).forEach(([m, a, b], i) =>
    parts.push([m, prism(8, i ? at(a) : 0.29, i ? at(b) : 0.28, a, b)])
  );
  const blade = (angle: number, from: Point, to: Point, low: number, high: number) => {
    const g = new THREE.CylinderGeometry(high, low, 1, 4, 1).rotateY(Math.PI / 4).scale(1, 1, 0.1);
    const [dx, dy] = [to[0] - from[0], to[1] - from[1]];
    return flat(g.scale(1, Math.hypot(dx, dy), 1).rotateX(Math.atan2(dx, dy)).translate(0, (from[1] + to[1]) / 2, (from[0] + to[0]) / 2).rotateY(angle));
  };
  for (let i = 0; i < 14; i++) parts.push([k.brass, blade((i * Math.PI) / 7, [0.034, 0.28], [0.25, 0.965], 0.013, 0.0755)]);
  // o friso claro na quina entre uma haste e outra
  for (let i = 0; i < 14; i++) parts.push([k.gold, blade(((i + 0.5) * Math.PI) / 7, [0.037, 0.28], [0.2555, 0.965], 0.004, 0.0065)]);
  // as hastes curtas, de ponta cortada na diagonal
  for (let i = 0; i < 6; i++) {
    const fin = new THREE.Shape();
    fin.moveTo(0.045, 0.28);
    fin.quadraticCurveTo(0.1, 0.4, 0.235, 0.56);
    fin.lineTo(0.175, 0.6);
    fin.quadraticCurveTo(0.08, 0.44, 0.03, 0.3);
    parts.push([k.brass, new THREE.ExtrudeGeometry(fin, { depth: 0.012, bevelEnabled: true, bevelSize: 0.002, bevelThickness: 0.002, bevelSegments: 1, curveSegments: 16 }).translate(0, 0, -0.006).rotateY((i * Math.PI) / 3 + 0.26)]);
  }
  parts.push([k.gold, turn([[0, 0.27], [0.09, 0.285], [0.07, 0.31], [0.045, 0.4], [0.03, 0.5], [0, 0.52]], true, 40)]);
  parts.push([k.gold, prism(14, 0.258, 0.262, 0.957, 0.98)], [k.white, turn([[0.24, 0.98], [0.2, 0.985], [0.16, 0.996], [0.08, 1.004], [0, 1.006]])]);
  parts.push([k.black, new THREE.CylinderGeometry(0.045, 0.045, 0.006, 5).translate(0, 1.005, 0)]);
  for (let i = 0; i < 5; i++) parts.push([k.black, new THREE.CylinderGeometry(0.03, 0.03, 0.006, 5).translate(0, 0.992, 0.15).rotateY((i * Math.PI * 2) / 5 + Math.PI / 5)]);
  const lean = Math.atan(0.2);
  parts.push([k.gold, new THREE.BoxGeometry(0.168, 0.152, 0.006).rotateX(-lean).translate(0, 0.182, 0.217)]);
  parts.push([lettering(k, ['CATARINENSE', '2019', 'CAMPEÃO'], 0.156, 0.14, '#f0c65c', '#0d0d0f'), plate(0.156, 0.14, 0.183, 0.2215, lean)]);
  // os quatro parafusos que seguram a placa
  for (const x of [-0.079, 0.079]) for (const y of [-0.069, 0.069]) parts.push([k.silver, new THREE.CylinderGeometry(0.0085, 0.0085, 0.014, 18).rotateX(Math.PI / 2).translate(x, y, 0.004).rotateX(-lean).translate(0, 0.182, 0.22)]);
  return parts;
};

/** 2021, taça Salézio Kindermann: prata facetada, letreiro no aro, alças altas e fitas. */
const facets: Build = (k) => {
  const parts: Part[] = [];
  const N = 10;
  const body = flat(new THREE.LatheGeometry(new THREE.SplineCurve([[0.115, 0.33], [0.118, 0.42], [0.15, 0.56], [0.205, 0.7], [0.245, 0.8]].map(([x, y]) => new THREE.Vector2(x, y))).getPoints(48), N).rotateY(Math.PI / N));
  // uma faceta polida, outra fosca
  const size = 48 * 2 * 3;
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
    [k.brass, turn([[0, 0], [0.262, 0], [0.268, 0.01], [0.262, 0.022], [0.235, 0.05], [0.2, 0.1], [0.178, 0.13], [0.172, 0.142]])],
    [k.brass, turn([[0.172, 0.142], [0.15, 0.15], [0.12, 0.176], [0.085, 0.198], [0.05, 0.212], [0.036, 0.25], [0.036, 0.285]], true)],
    [k.brass, new THREE.LatheGeometry([...shell.getPoints(60), new THREE.Vector2(0.236, 1.004), new THREE.Vector2(0.23, 1), ...shell.getPoints(30).reverse().map((p) => new THREE.Vector2(Math.max(0, p.x - 0.01), p.y))], 96)],
    [lettering(k, ['CATARINENSE', '2025'], 0.2, 0.085, 'rgba(92,58,8,.85)'), new THREE.CylinderGeometry(0.2375, 0.2265, 0.09, 24, 1, true, -0.45, 0.9).translate(0, 0.855, 0)],
    [lettering(k, ['CAMPEÃO'], 0.14, 0.05, '#4a3208', '#f0d79a'), plate(0.14, 0.05, 0.078, 0.2235, 0.62)],
  ];
  for (const s of [1, -1]) {
    const line = new THREE.CatmullRomCurve3([[0.168, 0.14], [0.1, 0.2], [0.05, 0.27], [0.078, 0.35], [0.128, 0.46], [0.178, 0.6], [0.217, 0.75]].map(([x, y]) => new THREE.Vector3(s * x, y, 0)));
    parts.push([k.gold, new THREE.TubeGeometry(line, 60, 0.012, 10)]);
    for (let i = 0; i < 96; i++) {
      const t = i / 95, p = line.getPoint(t), w = line.getTangent(t), r = 0.021 * (1 - 0.55 * t);
      parts.push([k.gold, new THREE.TorusGeometry(r * 0.8, r * 0.36, 7, 14).rotateX(Math.PI / 2 + (i % 2 ? 0.45 : -0.45)).rotateZ(Math.atan2(-w.x, w.y)).translate(p.x, p.y, p.z)]);
    }
  }
  return parts;
};

/** Copa Sul-Sudeste: lâmina espelhada e abaulada, com frisos e estrela em contorno, laterais douradas em ondas, base preta. */
const blade: Build = (k) => {
  const half = (y: number) => 0.112 + 0.076 * ((y - 0.235) / 0.7) ** 1.15;
  const top = (x: number) => 0.955 - x * 0.19;
  const swell = (x: number, y: number) => 0.024 * (1 - (x / half(y)) ** 2);
  /** Acompanha a curva da lâmina. */
  const bend = (g: THREE.BufferGeometry) => {
    const p = g.getAttribute('position');
    for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) + swell(p.getX(i), Math.max(0.235, p.getY(i))));
    g.computeVertexNormals();
    return g;
  };
  const face = (side: number) => {
    const g = new THREE.PlaneGeometry(1, 1, 28, 40), p = g.getAttribute('position');
    for (let i = 0; i < p.count; i++) {
      const u = p.getX(i) * 2, v = p.getY(i) + 0.5;
      let y = 0.235 + v * 0.72;
      for (let k = 0; k < 3; k++) y = 0.235 + v * (top(u * half(y)) - 0.235);
      const x = u * half(y);
      p.setXYZ(i, x, y, 0.056 + swell(x, y));
    }
    g.computeVertexNormals();
    return side < 0 ? g.scale(-1, 1, 1).rotateY(Math.PI) : g;
  };
  const shape = new THREE.Shape();
  const rise = Array.from({ length: 25 }, (_, i) => i / 24);
  shape.setFromPoints([...rise.map((t) => [half(0.235 + t * (top(0.185) - 0.235)), 0.235 + t * (top(0.185) - 0.235)]), ...rise.map((t) => 1 - t).map((t) => [-half(0.235 + t * (top(-0.19) - 0.235)), 0.235 + t * (top(-0.19) - 0.235)])].map(([x, y]) => new THREE.Vector2(x, y)));
  const parts: Part[] = [
    [k.matte, box(0.4, 0.165, 0.34, 0, 0.0825, 0)],
    [k.matte, box(0.345, 0.075, 0.28, 0, 0.2, 0)],
    [k.satinGold, new THREE.ExtrudeGeometry(shape, { depth: 0.112, bevelEnabled: false }).translate(0, 0, -0.056)],
    [k.silver, face(1)], [k.silver, face(-1)],
    [lettering(k, ['COPA SUL-SUDESTE'], 0.315, 0.062, '#8d9296', '#e3e6e8'), plate(0.315, 0.062, 0.2, 0.1412)],
  ];
  for (let i = 0; i < 11; i++) {
    const y = 0.27 + i * 0.034, w = half(y) * 0.985;
    parts.push([k.satin, tube(Array.from({ length: 9 }, (_, n): [number, number, number] => {
      const x = w * (n / 4 - 1), up = y + 0.012 * (x / w) ** 2;
      return [x, up, 0.0562 + swell(x, up)];
    }), 0.0021, 28)]);
  }
  // a estrela de quatro pontas, só o contorno, com os braços compridos dos lados
  const outline = (grow: number) => {
    const r = [0.082, 0.13, 0.104, 0.13].map((v) => v * grow), at = 0.017 * grow;
    const path = new THREE.Path();
    path.moveTo(0, r[0]);
    path.quadraticCurveTo(at, at, r[1], at * 0.5);
    path.quadraticCurveTo(at, -at * 0.6, 0, -r[2]);
    path.quadraticCurveTo(-at, -at * 0.6, -r[3], at * 0.5);
    path.quadraticCurveTo(-at, at, 0, r[0]);
    return path.getPoints(14);
  };
  const ring = new THREE.Shape(outline(1));
  ring.holes.push(new THREE.Path(outline(0.52)));
  parts.push([k.gold, bend(new THREE.ExtrudeGeometry(ring, { depth: 0.004, bevelEnabled: true, bevelSize: 0.002, bevelThickness: 0.002, bevelSegments: 1 }).translate(0, 0.775, 0.057))]);
  // ondas gravadas nas laterais
  for (const s of [1, -1])
    for (let n = 0; n < 7; n++)
      parts.push([n % 2 ? k.gold : k.matte, tube(Array.from({ length: 22 }, (_, i): [number, number, number] => {
        const y = 0.245 + (i / 21) * (top(s * 0.188) - 0.255);
        return [s * half(y), y, -0.045 + n * 0.015 + Math.sin(i * 0.95 + n * 0.5) * 0.007];
      }), 0.0028, 70)]);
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
  'serie-c-1998': urn, 'catarinense-1975': lidded, 'catarinense-1997': eagle,
  'catarinense-2012': facade, 'catarinense-2019': rods, 'catarinense-2021': facets, 'catarinense-2025': cone, 'sul-sudeste-2026': blade,
  national: classic, regional: classic, state: classic, city: classic, friendly: classic,
};
/** Altura na prateleira da sala: quanto maior a conquista, maior. */
const TALL: Record<CupModel, number> = {
  'serie-c-1998': 1.95, 'catarinense-1975': 1.5, 'catarinense-1997': 1.75,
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
