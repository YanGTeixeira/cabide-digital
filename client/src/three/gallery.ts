import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { ShirtSummary } from '@/types';
import { buildRail, RAIL_Y } from './buildShirt';
import { disposeTree, type Twist } from './cloth';
import { adaptiveResolution, createDresser, spring, step, type Spring } from './dresser';
import { woodTexture } from './wardrobe';

/**
 * Sala do museu: uma parede que se percorre de lado. Quem manda no lugar de tudo
 * é a página: cada camisa é desenhada onde está o espaço dela (`frame`), e a
 * câmera anda junto com a rolagem. Assim as plaquinhas são texto de verdade, e
 * dedo, teclado e leitor de tela funcionam sem nada especial.
 */
interface Options {
  wall: string;
  /** Força da luz na parede: a clara estoura fácil. */
  glow: number;
  /** Reduz o movimento: luzes já acesas, camisas paradas. */
  still: boolean;
}
export interface Hung {
  shirt: ShirtSummary;
  frame: HTMLElement;
}
interface Item extends Hung {
  pivot: THREE.Group;
  body: THREE.Group;
  pool: THREE.Mesh;
  x: number;
  yaw: Spring;
  z: Spring;
  twist: Twist;
  twistSpeed: number;
  asked: boolean;
}

const HOOK_TOP = 0.5; // do alto do cabide até a barra, o que precisa caber no espaço
const SPAN = 3.55;
const WALL_Z = -0.42;

/** Mancha de luz de um refletor de teto na parede. */
function poolTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const glow = ctx.createRadialGradient(128, 104, 0, 128, 118, 126);
  glow.addColorStop(0, 'rgba(255,255,255,1)');
  glow.addColorStop(0.45, 'rgba(255,255,255,.55)');
  glow.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, 256, 256);
  return new THREE.CanvasTexture(canvas);
}

export function createGallery(pane: HTMLElement, scroller: HTMLElement, hung: Hung[], { wall, glow: shine, still }: Options) {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.autoUpdate = false; // ver draw()
  const canvas = renderer.domElement;
  pane.append(canvas);

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  const environment = pmrem.fromScene(new RoomEnvironment(), 0.04);
  scene.environment = environment.texture;
  const light = new THREE.DirectionalLight(0xfff3e2, 1);
  light.castShadow = true;
  light.shadow.mapSize.set(1024, 1024);
  light.shadow.normalBias = 0.03;
  light.shadow.radius = 4;
  scene.add(light, light.target);
  const camera = new THREE.PerspectiveCamera(24, 1, 0.1, 80);

  const plane = new THREE.PlaneGeometry(1, 1);
  const backdrop = new THREE.Mesh(plane, new THREE.MeshStandardMaterial({ color: wall, roughness: 0.95 }));
  const wood = woodTexture();
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(1, 9), new THREE.MeshStandardMaterial({ map: wood, color: 0xffe2c0, roughness: 0.55 }));
  floor.rotation.x = -Math.PI / 2;
  const skirting = new THREE.Mesh(new THREE.BoxGeometry(1, 0.16, 0.05), new THREE.MeshStandardMaterial({ color: new THREE.Color(wall).multiplyScalar(0.72), roughness: 0.7 }));
  const rail = buildRail();
  rail.position.z = -0.02;
  for (const part of [backdrop, floor, skirting]) part.receiveShadow = true;
  scene.add(backdrop, floor, skirting, rail);

  const dresser = createDresser(renderer);
  const glow = new THREE.MeshBasicMaterial({ map: poolTexture(), color: 0xffe9cc, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false });
  const items = hung.map((h): Item => {
    const pivot = new THREE.Group();
    const body = new THREE.Group();
    body.position.y = -RAIL_Y;
    pivot.add(body);
    pivot.position.y = RAIL_Y;
    const pool = new THREE.Mesh(plane, glow);
    pool.scale.set(4.6, 5, 1);
    scene.add(pivot, pool);
    return { ...h, pivot, body, pool, x: 0, yaw: spring(0), z: spring(0), twist: { value: 0 }, twistSpeed: 0, asked: false };
  });

  const view = { width: 6, height: 5, unit: 0.01 }; // unit: medida do molde por pixel da página
  const lights = spring(still ? 1 : 0);
  let near: Item | null = null;
  let pointer = 0;
  let disposed = false;
  let placed = false;
  let frame = 0;
  let previous = 0;
  let frames = 0;
  let walked = -1;

  /** Lê da página onde fica cada camisa. */
  function measure() {
    const [w, h] = [pane.clientWidth, pane.clientHeight];
    if (!w || !h || !items.length) return;
    renderer.setSize(w, h);
    const page = scroller.getBoundingClientRect();
    const boxes = items.map((item) => item.frame.getBoundingClientRect());
    view.unit = SPAN / boxes[0].height;
    view.width = w * view.unit;
    view.height = h * view.unit;
    const top = HOOK_TOP + (boxes[0].top - page.top) * view.unit;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    camera.position.set(0, top - view.height / 2, view.height / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))));
    items.forEach((item, i) => {
      item.x = (boxes[i].left + boxes[i].width / 2 - page.left + scroller.scrollLeft) * view.unit;
      item.pool.position.set(item.x, -1.15, WALL_Z + 0.01);
    });

    const length = scroller.scrollWidth * view.unit + view.width * 2;
    const middle = length / 2 - view.width;
    const ground = top - (h - parseFloat(getComputedStyle(scroller).getPropertyValue('--floor'))) * view.unit;
    backdrop.scale.set(length, view.height * 2, 1);
    backdrop.position.set(middle, ground + view.height, WALL_Z);
    floor.scale.x = skirting.scale.x = length;
    floor.position.set(middle, ground, WALL_Z + 4.5);
    wood.wrapT = THREE.RepeatWrapping;
    wood.repeat.set(length / 3, 1);
    skirting.position.set(middle, ground + 0.08, WALL_Z + 0.02);
    rail.position.x = middle;
    rail.scale.y = length / 60; // o cilindro está deitado: y é o comprimento
    const reach = view.width / 2 + 2;
    Object.assign(light.shadow.camera, { left: -reach, right: reach, top: 3, bottom: -4, near: 1, far: 14 });
    light.shadow.camera.updateProjectionMatrix();
    placed = true;
    walked = -1;
    wake();
  }

  /** Veste as camisas perto da vista, três por vez, e guarda as que ficaram pra trás. */
  let dressing = 0;
  function dressNear() {
    if (disposed || !placed) return;
    const away = (item: Item) => Math.abs(item.x - camera.position.x) - view.width / 2;
    for (const item of items)
      if (item.asked && item.body.children.length && away(item) > 9) {
        dresser.undress(item.body);
        item.asked = false;
      }
    while (dressing < 3) {
      const [next] = items.filter((item) => !item.asked && away(item) < 4).sort((a, b) => away(a) - away(b));
      if (!next) break;
      next.asked = true;
      dressing++;
      void dresser.dress(next.body, next.shirt, next.twist).finally(() => {
        dressing--;
        if (!dressing) lights.goal = 1; // as luzes acendem com as primeiras já na parede
        dressNear();
        wake();
      });
    }
  }
  const lateLights = window.setTimeout(() => {
    lights.goal = 1;
    wake();
  }, 2500);

  const resolution = adaptiveResolution(renderer, () => draw(true));
  let drawn = 0;
  function draw(final = false) {
    // a sombra acompanha em quadros alternados; parada, sai exata
    if (final || drawn++ % 2 === 0) renderer.shadowMap.needsUpdate = true;
    const { x } = camera.position;
    light.position.set(x - 0.8, 4.4, 6);
    light.target.position.set(x, -1.3, 0);
    light.intensity = 0.15 + 1.75 * lights.value;
    scene.environmentIntensity = 0.1 + 0.42 * lights.value;
    glow.opacity = shine * lights.value;
    for (const item of items) {
      item.pivot.position.set(item.x, RAIL_Y, item.z.value);
      item.pivot.rotation.y = item.yaw.value;
      item.pivot.visible = item.pool.visible = Math.abs(item.x - x) < view.width / 2 + 2.6;
    }
    renderer.render(scene, camera);
  }

  /** A câmera fica onde a página está rolada. Devolve se andou desde o último quadro. */
  function walk() {
    const at = scroller.scrollLeft;
    if (at === walked) return false;
    walked = at;
    camera.position.x = (at + pane.clientWidth / 2) * view.unit;
    dressNear();
    return true;
  }
  function aim() {
    for (const item of items) {
      // cada camisa se vira de leve pra quem passa; a apontada, pro cursor
      const side = THREE.MathUtils.clamp((item.x - camera.position.x) / view.width, -1, 1);
      item.yaw.goal = still ? 0 : -side * 0.34 + (item === near ? pointer * 0.5 : 0);
      item.z.goal = item === near && !still ? 0.14 : 0;
    }
  }
  function advance(dt: number) {
    let moving = step(lights, 9, 6, dt);
    for (const item of items) {
      const before = item.yaw.speed;
      let energy = step(item.yaw, 40, 9, dt) + step(item.z, 50, 12, dt);
      const push = THREE.MathUtils.clamp((item.yaw.speed - before) / dt, -40, 40);
      item.twistSpeed += (-item.twist.value * 60 - item.twistSpeed * 5 - push * 0.5) * dt;
      item.twist.value = THREE.MathUtils.clamp(item.twist.value + item.twistSpeed * dt, -0.5, 0.5);
      energy += Math.abs(item.twist.value) + Math.abs(item.twistSpeed);
      if (item.pivot.visible) moving = Math.max(moving, energy);
    }
    return moving;
  }
  function tick(now: number) {
    if (frames++) resolution.pace(now - previous);
    const elapsed = THREE.MathUtils.clamp((now - previous) / 1000, 0.004, 0.2);
    previous = now;
    const walking = walk();
    aim();
    const steps = Math.ceil(elapsed / 0.032);
    let moving = 0;
    for (let i = 0; i < steps; i++) moving = advance(elapsed / steps);
    const going = walking || moving > 0.012;
    draw(!going);
    frame = going ? requestAnimationFrame(tick) : 0; // parado, não gasta bateria
    if (!going) resolution.rest();
  }
  function settle() {
    frame = 0;
    walk();
    aim();
    for (const item of items) for (const s of [item.yaw, item.z]) s.value = s.goal;
    lights.value = lights.goal;
    draw(true);
  }
  function wake() {
    if (disposed || frame || !placed) return;
    resolution.start();
    frames = 0;
    previous = performance.now();
    frame = requestAnimationFrame(still ? settle : tick);
  }

  const onPointer = (e: PointerEvent) => {
    if (e.pointerType !== 'mouse') return;
    const over = e.type === 'pointerleave' ? null : (items.find((item) => item.frame.contains(e.target as Node)) ?? null);
    if (over) {
      const box = over.frame.getBoundingClientRect();
      pointer = (e.clientX - box.left) / box.width - 0.5;
    }
    if (!over && !near) return;
    near = over;
    wake();
  };
  scroller.addEventListener('scroll', wake, { passive: true });
  scroller.addEventListener('pointermove', onPointer);
  scroller.addEventListener('pointerleave', onPointer);
  const resize = new ResizeObserver(measure);
  resize.observe(pane);

  return () => {
    disposed = true;
    clearTimeout(lateLights);
    resolution.stop();
    cancelAnimationFrame(frame);
    resize.disconnect();
    scroller.removeEventListener('scroll', wake);
    scroller.removeEventListener('pointermove', onPointer);
    scroller.removeEventListener('pointerleave', onPointer);
    dresser.dispose();
    disposeTree(scene);
    environment.dispose();
    pmrem.dispose();
    renderer.dispose();
    canvas.remove();
  };
}
