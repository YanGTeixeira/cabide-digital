import type { ArenaSide, ArenaSpec } from '@/utils/stadiums';
import { arc, chance, lampHead, line, out, type Clay, type Hex, type Lamp, type Spot, type V3 } from '@/three/stadium';

/**
 * Estádio montado por uma descrição curta: que lados existem, quantas fileiras, o que é coberto, a cor das cadeiras.
 * As contagens vêm de fotos; as medidas entre elas são de arquibancada comum, por isso a maquete é aproximada.
 */
const ROW = 0.8;
const hex = (color: string): Hex => parseInt(color.slice(1), 16);
const CONCRETE = 0xb5b2aa, GLASS = 0x2b3844, POST = 0xc9cbca;

/** O contorno: dois trechos retos de cada lado e quatro cantos redondos. */
const shapeOf = (s: ArenaSpec) => (s.track ? { cx: 42, cz: 2, r: 46 } : s.oval ? { cx: 36, cz: 14, r: 30 } : { cx: 51, cz: 33, r: 7 });

const rowsOf = (side: ArenaSide | null) => (side ? side.rows.reduce((n, r) => n + r, 0) : 0);
/** Quanto a construção avança para fora do contorno, no lado mais fundo. */
const depthOf = (s: ArenaSpec) => Math.max(0, ...Object.values(s.sides).map((side) => rowsOf(side) * ROW + (side?.boxes ? 5 : 0) + (side && side.rows.length > 1 ? 1 : 0)));
/** Metade da largura e da profundidade da base. */
export function spanOf(s: ArenaSpec): [number, number] {
  const { cx, cz, r } = shapeOf(s), margin = depthOf(s) + (s.around === 'city' ? 34 : 24);
  return [cx + r + margin, cz + r + margin];
}

export function arena(clay: Clay, s: ArenaSpec, lamps: V3[]): Lamp[] {
  const { cx, cz, r } = shapeOf(s);
  const half = Math.PI / 2, n = s.oval || s.track ? 22 : 7;
  const [w, l] = [cz + r, cx + r];
  const straight = (x0: number, z0: number, x1: number, z1: number, nx: number, nz: number) => {
    const all = line(x0, z0, x1, z1, nx, nz);
    // um trecho a cada dois metros e meio chega: o olho não vê a diferença, e a maquete fica leve
    const few = Math.max(1, Math.round((all.length - 1) / 2.5));
    return Array.from({ length: few + 1 }, (_, i) => all[Math.round((i / few) * (all.length - 1))]);
  };
  const sides = {
    main: straight(cx, w, -cx, w, 0, 1),
    endA: straight(-l, cz, -l, -cz, -1, 0),
    far: straight(-cx, -w, cx, -w, 0, -1),
    endB: straight(l, -cz, l, cz, 1, 0),
  };
  const corners: { path: Spot[]; next: [keyof typeof sides, keyof typeof sides] }[] = [
    { path: arc(-cx, cz, r, half, half * 2, n), next: ['main', 'endA'] },
    { path: arc(cx, cz, r, 0, half, n), next: ['main', 'endB'] },
    { path: arc(-cx, -cz, r, half * 2, half * 3, n), next: ['far', 'endA'] },
    { path: arc(cx, -cz, r, -half, 0, n), next: ['far', 'endB'] },
  ];
  const [roof, wall] = [hex(s.roof), hex(s.wall)];
  const roofs: { path: Spot[]; d: number; y: number }[] = [];

  function stand(path: Spot[], side: ArenaSide) {
    const seat = side.seats ? hex(side.seats) : null;
    let from = 0.6, low = 1.3, end = { d: from, y: low };
    side.rows.forEach((rows, tier) => {
      if (tier) {
        // entre um anel e outro: camarotes ou só a laje
        clay.sweep(path, [[end.d, end.y], [end.d, end.y + 3]], (i) => (side.boxes ? (i % 3 ? GLASS : 0xe6e8e8) : 0x77756f));
        [from, low] = [end.d - 1.6, end.y + 3.2];
        clay.sweep(path, [[from, low - 1.1], [from, low], [from + 1.6, low]], 0xd9dad8);
      }
      const aisle = (i: number) => i % 5 === 4;
      end = clay.steps(path, { from, front: low, rows, depth: ROW, rise: 0.4 + tier * 0.09, step: (i) => (aisle(i) ? 0xc9c6bd : CONCRETE), seat: seat === null ? undefined : (i) => (aisle(i) ? null : seat), side: wall });
    });
    let [back, top] = [end.d, end.y];
    if (side.boxes && side.rows.length === 1) {
      clay.slab(path, [[back, top], [back, top + 3.4], [back + 4, top + 3.4], [back + 4, top]], (i, k) => (k === 0 ? (i % 3 ? GLASS : 0xe6e8e8) : wall), wall);
      [back, top] = [back + 4, top + 3.4];
    }
    const covered = side.roof !== 'none', ceiling = top + (covered ? 4.6 : 1.1);
    if (s.facade === 'open') {
      // por baixo se vê a laje inclinada e os pilares
      clay.sweep(path, [[0.6, 0], [back, top - 0.7], [back, top + 1.1], [back + 0.25, top + 1.1], [back + 0.25, top - 0.7]], wall);
      for (let i = 0; i < path.length; i += 3) {
        clay.bar(out(path[i], back - 0.4, 0), out(path[i], back - 0.4, top - 0.4), 0.7, wall);
        if (back > 14) clay.bar(out(path[i], back * 0.55, 0), out(path[i], back * 0.55, top * 0.5), 0.6, wall);
      }
    } else if (s.facade === 'skin') {
      // a casca passa da altura da arquibancada e encosta na cobertura
      const bulge = 3.4;
      clay.sweep(path, [[back + 0.4, 3.4], [back + bulge, ceiling * 0.45], [back + bulge, ceiling * 0.75], [back + 1, ceiling]], (i, k) => (k === 1 ? wall : (i + k) % 2 ? wall : wall));
      clay.sweep(path, [[back, 0], [back, 3.4], [back + 0.4, 3.4]], (i) => (i % 3 ? GLASS : 0xdadcdc));
      clay.sweep(path, [[back, top], [back, ceiling]], 0x8f9698);
      for (let i = 0; i < path.length; i += 2) clay.bar(out(path[i], back + bulge + 0.1, ceiling * 0.42), out(path[i], back + 1.1, ceiling), 0.22, 0xffffff);
    } else {
      clay.sweep(path, [[back, top], [back, top + 1.1], [back + 0.35, top + 1.1], [back + 0.35, 0]], wall);
      for (let i = 0; i < path.length; i += 3) {
        const [x, , z] = out(path[i], back + 0.5, 0);
        clay.box(x, 0, z, 0.8, top + 1.1, 0.5, 0xd8d5cc, Math.atan2(path[i].nx, path[i].nz));
      }
      for (let y = 3.4; y < top - 1; y += 4) clay.sweep(path, [[back + 0.42, y], [back + 0.42, y + 1.4]], (i) => (i % 3 === 0 ? wall : 0x3a4852));
    }
    if (covered) {
      const front = side.roof === 'full' ? 0.4 : back * 0.48;
      const rise = 1.2 + (back - front) * 0.06;
      clay.slab(path, [[front, ceiling + rise], [back + 1.2, ceiling + 0.4], [back + 1.2, ceiling - 0.2], [front, ceiling + rise - 0.6]], roof, roof);
      for (let i = 0; i < path.length; i += 4) {
        clay.bar(out(path[i], back - 0.2, top), out(path[i], back - 0.2, ceiling), 0.35, POST);
        clay.bar(out(path[i], back - 0.2, ceiling - 1.6), out(path[i], front + (back - front) * 0.4, ceiling + rise * 0.55), 0.22, POST);
      }
      roofs.push({ path, d: front, y: ceiling + rise });
    }
  }

  for (const key of Object.keys(sides) as (keyof typeof sides)[]) {
    const side = s.sides[key], path = sides[key];
    if (!side) continue;
    const cut = Math.floor(((path.length - 1) * (1 - side.wide)) / 2);
    stand(cut ? path.slice(cut, path.length - cut) : path, side);
  }
  corners.forEach(({ path, next: [a, b] }, i) => {
    const [x, y] = [s.sides[a], s.sides[b]];
    if (!s.corners[i] || !x || !y) return;
    const less = rowsOf(x) <= rowsOf(y) ? x : y;
    // o canto segue o vizinho mais baixo e só é coberto quando os dois são
    stand(path, { ...less, wide: 1, boxes: x.boxes && y.boxes, roof: x.roof === y.roof ? x.roof : 'none' });
  });
  // onde não há arquibancada, um muro fecha o terreno
  const [spanX, spanZ] = spanOf(s).map((v) => v - 12);
  for (const [key, x, z, long, turn] of [['main', 0, w + 5, cx * 2, 0], ['far', 0, -w - 5, cx * 2, 0], ['endA', -l - 5, 0, Math.max(40, cz * 2), half], ['endB', l + 5, 0, Math.max(40, cz * 2), half]] as const) if (!s.sides[key]) clay.box(x, 0, z, long, 2.6, 0.3, 0xe4e1d8, turn);

  // bancos de reservas e placas em volta do campo
  const [px, pz] = [s.field[0] / 2 + 3.4, s.field[1] / 2 + 3.4];
  for (const x of [-18, 18]) clay.box(x, 0, pz + 1.6, 9, 2, 1.4, 0xe9ebea);
  const ads = [wall, 0xf0f1ee, 0x3b5f8a, 0xe2ba36];
  for (let x = -44; x <= 44; x += 11) clay.box(x, 0, -pz, 9.6, 0.9, 0.15, ads[Math.abs(x) % 4]);
  for (const x of [-px, px]) for (const z of [-26, -15, 15, 26]) clay.box(x, 0, z, 9.6, 0.9, 0.15, ads[Math.abs(z) % 4], half);

  // o entorno
  const plot = (spot: number): [number, number] => {
    const t = (spot / 26) * Math.PI * 2 + chance(spot) * 0.12, k = 1 / Math.max(Math.abs(Math.cos(t)), Math.abs(Math.sin(t)));
    return [Math.cos(t) * k * spanX, Math.sin(t) * k * spanZ];
  };
  for (let i = 0; i < 26; i++) {
    const [x, z] = plot(i);
    // a frente fica baixa, para não esconder o estádio
    const front = z > spanZ * 0.7;
    if (s.around === 'green' || (s.around === 'suburb' && i % 3 === 0) || (front && i % 2)) clay.tree(x, z, 7 + chance(i) * 5, i);
    else if (s.around === 'city' && !front) clay.box(x, 0, z, 9 + chance(i) * 7, 12 + chance(i + 40) * 30, 9 + chance(i + 9) * 5, [0xd9d4ca, 0xc4c8cb, 0xe3ded2, 0xb9b3a8][i % 4]);
    else clay.house(x, z, 8 + chance(i) * 4, 7 + chance(i + 5) * 3, 3.4 + chance(i + 3) * 2, 0xe6e0d2, i % 2 ? 0xa8654a : 0x8f5a45, chance(i) * 0.3);
  }

  if (s.lights === 'none') return [];
  const lit: V3[] = [];
  const long = roofs.filter(({ path }) => path === sides.main || path === sides.far || (path[0].nz !== 0 && Math.abs(path[0].nz) === 1 && path.length > 4));
  if (s.lights === 'roof' && long.length) {
    for (const { path, d, y } of long)
      for (const k of [0.1, 0.3, 0.5, 0.7, 0.9]) {
        const at = out(path[Math.round(k * (path.length - 1))], d + 0.6, y + 0.9);
        lampHead(clay, lamps, at, 6, 1, 0.9);
        if (k === 0.1 || k === 0.9) lit.push(at);
      }
  } else {
    const count = Math.max(1, Math.round((s.towers || 4) / 2));
    const reach = (side: 'main' | 'far') => rowsOf(s.sides[side]) * ROW + (s.sides[side]?.boxes ? 5 : 0) + 6;
    for (const side of ['main', 'far'] as const)
      for (let i = 0; i < count; i++) {
        const x = count === 1 ? 0 : (i / (count - 1) - 0.5) * 2 * (cx + (count === 2 ? 6 : 12));
        const at: V3 = [x, 34, (side === 'main' ? 1 : -1) * (w + reach(side))];
        clay.pole(at[0], at[2], 0, 33, 1, 0.6, 0xd4d6d5, 12);
        lampHead(clay, lamps, at, 5, 4, 1.05);
        if (i === 0 || i === count - 1) lit.push(at);
      }
  }
  return lit.map((at) => ({ at, toward: [at[0] * 0.3, 0, at[2] * 0.1] }));
}
