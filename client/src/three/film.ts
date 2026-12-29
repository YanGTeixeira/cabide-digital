import * as THREE from 'three';
import type { Autograph, Spot } from '@/types';
import type { Film } from '@/utils/poster';
import { UNIT as MOLD, type ShirtShape } from './buildShirt';
import type { Cover } from './cloth';
import { createSignature, inkFrame } from './signature';

/** O que muda durante o filme. `zoom` vai de 0 (parede inteira) a 1 (perto da assinatura). */
interface Pose {
  yaw: number;
  out: number; // o quanto saiu da moldura
  zoom: number;
}
interface Set {
  camera: THREE.PerspectiveCamera;
  body: THREE.Group;
  shape: ShirtShape;
  size: { width: number; height: number };
  /** A camisa gira sem raspar na parede. */
  place(pose: Pose): void;
  /** De 0 a 1. */
  light(on: number): void;
  twist: { value: number };
  covers: Record<Spot['side'], Cover | undefined>;
  render(): void;
}

const { clamp, smoothstep, smootherstep } = THREE.MathUtils;
const LIGHTS_ON = 0.9;
const INK_AT = 0.4; // altura da tela em que a assinatura fica; embaixo vai a etiqueta

/** Onde um ponto do molde fica no volume, nas medidas do próprio corpo. */
function anchorOf(body: THREE.Group, { side, x, y }: Spot) {
  const mesh = body.getObjectByName(side) as THREE.Mesh;
  const sign = side === 'front' ? 1 : -1;
  const world = mesh.matrixWorld;
  mesh.matrixWorld = new THREE.Matrix4();
  const ray = new THREE.Raycaster(new THREE.Vector3(x * MOLD, -y * MOLD, sign * 3), new THREE.Vector3(0, 0, -sign));
  const hit = ray.intersectObject(mesh)[0];
  mesh.matrixWorld = world;
  const normal = hit?.normal?.clone() ?? new THREE.Vector3(0, 0, sign);
  if (normal.z * sign < 0) normal.negate();
  return { position: hit?.point ?? new THREE.Vector3(x * MOLD, -y * MOLD, sign * 0.2), normal };
}

/**
 * O roteiro: a luz acende, a camisa sai da moldura, dá uma volta e volta pro lugar.
 * Com uma assinatura traçada, a câmera chega perto e ela é feita de novo.
 */
export function createFilm(set: Set, side: Spot['side'], autograph: Autograph | null, image: HTMLImageElement | null): Film & { dispose(): void } {
  const { camera, body, twist, size } = set;
  const start = side === 'back' ? Math.PI : 0;
  const cuts: { at: number; length: number; from: Pose; to: Pose }[] = [];
  let pose: Pose = { yaw: start, out: 0, zoom: 0 };
  let clock = 0;
  const to = (length: number, change: Partial<Pose>) => {
    const next = { ...pose, ...change };
    cuts.push({ at: clock, length, from: pose, to: next });
    pose = next;
    clock += length;
  };
  const wait = (length: number) => to(length, {});

  const { ink = null, spot = null } = autograph ?? {};
  const cover = spot ? set.covers[spot.side] : undefined;
  const signature = ink && spot && image && cover ? createSignature(image, set.shape, ink, cover) : null;
  let signing = 0;
  let close: { zoom: number; x: number; y: number; spot: Spot; anchor: ReturnType<typeof anchorOf> } | null = null;

  wait(1);
  to(0.5, { out: 1 });
  if (signature && ink && spot) {
    const framed = inkFrame(ink, spot.side);
    const anchor = anchorOf(body, framed.spot);
    const facing = -Math.atan2(anchor.normal.x, anchor.normal.z);
    /** O ângulo da assinatura de frente pra câmera, na volta mais próxima de `yaw`. */
    const near = (yaw: number) => facing + Math.round((yaw - facing) / (Math.PI * 2)) * Math.PI * 2;
    set.place({ yaw: facing, out: 1, zoom: 0 });
    camera.clearViewOffset();
    camera.updateMatrixWorld();
    const screen = (p: THREE.Vector3) => {
      const v = p.clone().applyMatrix4(body.matrixWorld).project(camera);
      return { x: ((v.x + 1) / 2) * size.width, y: ((1 - v.y) / 2) * size.height };
    };
    body.updateMatrixWorld();
    const [a, b] = [screen(anchor.position), screen(anchor.position.clone().add(new THREE.Vector3(0, 0.1, 0)))];
    const width = (Math.abs(b.y - a.y) / 0.1) * MOLD * framed.size;
    close = { zoom: clamp((size.width * 0.66) / width, 1.4, 5), ...a, spot: framed.spot, anchor };

    const write = () => {
      wait(0.3);
      signing = clock;
      wait(signature.duration / 1000);
      wait(1.4);
    };
    if (spot.side === side) {
      to(1.7, { yaw: start + Math.PI });
      wait(0.7);
      to(1.7, { yaw: start + Math.PI * 2 });
      to(1.2, { yaw: near(start + Math.PI * 2), zoom: 1 });
      write();
      to(1.2, { yaw: start + Math.PI * 2, zoom: 0 });
    } else {
      to(1.7, { yaw: near(start + Math.PI) });
      to(1.2, { zoom: 1 });
      write();
      to(1.2, { zoom: 0 });
      to(1.7, { yaw: start + Math.PI * 2 });
    }
  } else {
    to(1.9, { yaw: start + Math.PI });
    wait(0.9);
    to(1.9, { yaw: start + Math.PI * 2 });
  }
  to(0.6, { out: 0 });
  wait(2);
  const duration = clock;
  signature?.draw(0);
  signature?.attach();

  function poseAt(t: number): Pose {
    const cut = cuts.find((c) => t < c.at + c.length) ?? cuts[cuts.length - 1];
    const k = smootherstep(t, cut.at, cut.at + cut.length);
    const mix = (key: keyof Pose) => cut.from[key] + (cut.to[key] - cut.from[key]) * k;
    return { yaw: mix('yaw'), out: mix('out'), zoom: mix('zoom') };
  }

  // o tecido atrasa em relação ao cabide; em passos fixos, pro vídeo sair sempre igual
  const STEP = 1 / 120;
  let simulated = 0;
  let twistSpeed = 0;
  function swing(t: number) {
    if (t < simulated) simulated = twistSpeed = twist.value = 0;
    for (; simulated + STEP <= t; simulated += STEP) {
      const [a, b, c] = [-STEP, 0, STEP].map((d) => poseAt(Math.max(0, simulated + d)).yaw);
      const push = clamp((c - 2 * b + a) / (STEP * STEP), -40, 40);
      twistSpeed += (-twist.value * 60 - twistSpeed * 5 - push * 0.45) * STEP;
      twist.value = clamp(twist.value + twistSpeed * STEP, -0.5, 0.5);
    }
  }

  function penAt(tip: { x: number; y: number } | null | undefined) {
    if (!tip || !close) return null;
    const { position, normal } = close.anchor;
    const [dx, dy] = [(tip.x - close.spot.x) * MOLD, -(tip.y - close.spot.y) * MOLD];
    // no plano que encosta na camisa ali: de perto, basta
    const slope = -(normal.x * dx + normal.y * dy) / (Math.abs(normal.z) < 0.2 ? 0.2 * Math.sign(normal.z || 1) : normal.z);
    const lag = -twist.value * Math.pow(Math.max(0, -position.y) / 2.8, 1.4);
    const at = new THREE.Vector3(position.x + dx, position.y + dy, position.z + slope).applyAxisAngle(new THREE.Vector3(0, 1, 0), lag);
    body.updateMatrixWorld();
    at.applyMatrix4(body.matrixWorld).project(camera);
    return { x: ((at.x + 1) / 2) * size.width, y: ((1 - at.y) / 2) * size.height };
  }

  return {
    duration,
    show(t) {
      const now = clamp(t, 0, duration);
      const p = poseAt(now);
      swing(now);
      set.place(p);
      set.light(0.22 + 0.78 * smoothstep(now, 0.15, LIGHTS_ON));
      if (close && p.zoom > 0) {
        const zoom = Math.pow(close.zoom, p.zoom);
        // a mesma conta do zoom em torno de um ponto fixo: a assinatura vai direto pro lugar dela
        const k = (1 - 1 / zoom) / (1 - 1 / close.zoom);
        const left = k * (close.x - size.width / 2 / close.zoom);
        const top = k * (close.y - (size.height * INK_AT) / close.zoom);
        camera.setViewOffset(size.width, size.height, left, top, size.width / zoom, size.height / zoom);
      } else camera.clearViewOffset();
      camera.updateMatrixWorld();
      const ms = (now - signing) * 1000;
      const tip = signature?.draw(Math.max(0, ms));
      set.render();
      return { text: 1 - smoothstep(p.zoom, 0, 0.3), card: smoothstep(p.zoom, 0.75, 1), pen: ms > 0 ? penAt(tip) : null };
    },
    dispose: () => signature?.dispose(),
  };
}
