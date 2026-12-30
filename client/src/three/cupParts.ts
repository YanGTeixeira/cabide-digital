import * as THREE from 'three';
import type { Win } from '@/utils/cups';

export type Point = [number, number];
export type Part = [THREE.Material, THREE.BufferGeometry];
export type Kit = ReturnType<typeof createCupKit>;
export type Build = (kit: Kit, win: Win) => Part[];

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
    mahogany: make(0x3f1a10, 0, 0.3),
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
export function flat(geometry: THREE.BufferGeometry) {
  const plain = geometry.index ? geometry.toNonIndexed() : geometry;
  if (plain !== geometry) geometry.dispose();
  plain.computeVertexNormals();
  return plain;
}
export const box = (w: number, h: number, d: number, x: number, y: number, z: number) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
/** Tronco de `n` lados com uma face virada pra frente. */
export const prism = (n: number, bottom: number, top: number, from: number, to: number) => flat(new THREE.CylinderGeometry(top, bottom, to - from, n).rotateY(Math.PI / n).translate(0, (from + to) / 2, 0));
/** Contorno girado; `soft` arredonda a linha entre os pontos. */
export function turn(points: Point[], soft = false, segments = 72) {
  const path = points.map(([x, y]) => new THREE.Vector2(x, y));
  return new THREE.LatheGeometry(soft ? new THREE.SplineCurve(path).getPoints(path.length * 9) : path, segments);
}
export const tube = (points: [number, number, number][], radius: number, steps = 48) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p))), steps, radius, 12);
export const mirror = (make: (side: 1 | -1) => THREE.BufferGeometry[]) => [...make(1), ...make(-1)];
/** Chapa recortada: uma linha com largura que varia, extrudada. */
export function strap(line: Point[], width: (t: number) => number, depth: number, side: number) {
  const curve = new THREE.SplineCurve(line.map(([x, y]) => new THREE.Vector2(x, y)));
  const edge = (sign: number) =>
    Array.from({ length: 41 }, (_, i) => {
      const at = curve.getPoint(i / 40), way = curve.getTangent(i / 40), half = (width(i / 40) / 2) * sign;
      return new THREE.Vector2(side * (at.x - way.y * half), at.y + way.x * half);
    });
  const shape = new THREE.Shape([...edge(1), ...edge(-1).reverse()]);
  return new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelSize: 0.004, bevelThickness: 0.004, bevelSegments: 2, curveSegments: 1 }).translate(0, 0, -depth / 2);
}
export function star(radius: number, depth: number, at: [number, number, number]) {
  const points = Array.from({ length: 10 }, (_, i) => {
    const r = i % 2 ? radius * 0.42 : radius, a = (i * Math.PI) / 5;
    return new THREE.Vector2(Math.sin(a) * r, Math.cos(a) * r);
  });
  return new THREE.ExtrudeGeometry(new THREE.Shape(points), { depth, bevelEnabled: true, bevelSize: radius * 0.08, bevelThickness: depth * 0.4, bevelSegments: 2 }).translate(at[0], at[1], at[2] - depth / 2);
}

/** Letreiro gravado. Sem `back`, só as letras aparecem. */
export function lettering(kit: Kit, lines: string[], width: number, height: number, ink: string, back?: string, repeat = 1) {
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
export const plate = (w: number, h: number, y: number, z: number, lean = 0) => new THREE.PlaneGeometry(w, h).rotateX(-lean).translate(0, y, z);

/** Gomos: o raio sobe e desce em volta, mais forte no meio da altura. */
export function flute(g: THREE.BufferGeometry, from: number, to: number, count: number, depth: number) {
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
export function player(m: THREE.Material, at: [number, number, number], height: number, turned = 0): Part[] {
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
export function marble(kit: Kit, ground: string, vein: string, veins: number) {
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
