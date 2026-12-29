import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { ShirtSummary } from '@/types';
import type { Win } from '@/utils/cups';
import { mediaUrl } from '@/utils/api';
import { disposeTree, type Twist } from './cloth';
import { createCup, createCupKit, cupStudio, dimCups } from './cup';
import { adaptiveResolution, createDresser, spring, step, type Spring } from './dresser';
import { ceilingTexture, plaqueTexture, poolTexture, signTexture, washTexture } from './museumTextures';
import { woodTexture } from './wardrobe';

/**
 * Sala do museu em primeira pessoa. As camisas ficam em molduras nas duas
 * paredes compridas: a visita vai pela da esquerda até o fundo e volta pela da
 * direita. No fundo, a porta pra próxima sala.
 *
 * Aqui só existe o espaço. Todo texto que precisa ser lido é da página, que
 * pede as mudanças pelos métodos e fica sabendo delas por `events`.
 */
export type Stop = number | 'entrance' | null;
interface Options {
  shirts: ShirtSummary[];
  /** A taça ao lado de cada camisa, se houver. */
  cups: (Win | null)[];
  title: string;
  wall: string;
  dark: boolean;
  door: { over: string; name: string; wall: string } | null;
  start: Stop;
  /** Reduz o movimento: troca de lugar sem percorrer o caminho. */
  still: boolean;
}
interface Events {
  /** A camisa que está na frente mudou. */
  onStop(stop: Stop): void;
  /** Clicou na camisa que já está na frente. */
  onOpen(index: number): void;
  onDoor(): void;
}
export interface Museum {
  go(stop: Exclude<Stop, null> | 'door'): void;
  open(index: number | null): void;
  /** Vira a camisa aberta de costas ou de frente. */
  turn(): void;
  /** Quanto da tela está coberto, à direita e embaixo: a camisa fica no que sobra. */
  inset(right: number, bottom: number): void;
  dispose(): void;
}
interface Item {
  shirt: ShirtSummary;
  cup: boolean;
  spot: THREE.Group; // na parede, olhando pra dentro da sala
  body: THREE.Group;
  side: 1 | -1;
  z: number;
  out: Spring; // o quanto saiu da parede
  turn: Spring;
  twist: Twist;
  twistSpeed: number;
  asked: boolean;
}
interface Lamp {
  light: THREE.SpotLight;
  item: Item | null;
  power: Spring;
}

const WIDTH = 15;
const HEIGHT = 11;
const EYE = 4.5;
const NECK = 6;
const CENTER = NECK - 1.4; // meio da camisa
const GAP = 5.6; // de uma camisa à outra
const PORCH = 7; // da entrada à primeira
const BACK = 5; // da última ao fundo
const DOOR = { width: 4.4, height: 7 };
const CUP_ASIDE = 0.72; // da moldura ao meio da taça
const FOV = 50;

const box = (w: number, h: number, d: number, x = 0, y = 0, z = 0) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
const clamp = THREE.MathUtils.clamp;
/** O mesmo ângulo, pelo lado mais curto a partir de `from`. */
const nearest = (angle: number, from: number) => from + THREE.MathUtils.euclideanModulo(angle - from + Math.PI, Math.PI * 2) - Math.PI;

export function createMuseum(pane: HTMLElement, { shirts, cups, title, wall, dark, door, start, still }: Options, events: Events): Museum {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.toneMapping = THREE.NeutralToneMapping; // clareia sem mudar a cor das camisas
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.autoUpdate = false; // ver draw()
  const canvas = renderer.domElement;
  pane.append(canvas);

  const left = Math.ceil(shirts.length / 2);
  const length = PORCH + Math.max(1, left) * GAP + BACK;
  const tone = new THREE.Color(wall);

  const scene = new THREE.Scene();
  scene.background = tone.clone().multiplyScalar(0.4);
  scene.fog = new THREE.Fog(scene.background as THREE.Color, 34, 95);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const environment = pmrem.fromScene(new RoomEnvironment(), 0.04);
  scene.environment = environment.texture;
  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.3, 160);
  camera.rotation.order = 'YXZ';
  const sun = new THREE.HemisphereLight(0xfff4e4, 0x6b5442, 0);
  scene.add(sun);

  // ——— o prédio
  const plane = new THREE.PlaneGeometry(1, 1);
  const wash = washTexture();
  const paint = new THREE.MeshStandardMaterial({ color: tone, map: wash, roughness: 0.94 });
  const trim = new THREE.MeshStandardMaterial({ color: tone.clone().multiplyScalar(0.55), roughness: 0.6 });
  const metal = new THREE.MeshStandardMaterial({ color: 0x15171a, roughness: 0.45, metalness: 0.4 });
  const brass = new THREE.MeshStandardMaterial({ color: 0xc9ad7f, roughness: 0.5, metalness: 0.15 });
  const add = (geometry: THREE.BufferGeometry, material: THREE.Material, place?: (mesh: THREE.Mesh) => void) => {
    const mesh = new THREE.Mesh(geometry, material);
    place?.(mesh);
    mesh.receiveShadow = true;
    scene.add(mesh);
    return mesh;
  };
  const wood = woodTexture();
  wood.wrapT = THREE.RepeatWrapping;
  wood.repeat.set(2.6, length / 7);
  wood.anisotropy = 8;
  add(plane, new THREE.MeshStandardMaterial({ map: wood, color: 0xffe2c0, roughness: 0.34, envMapIntensity: 0.7 }), (m) => {
    m.rotation.x = -Math.PI / 2;
    m.scale.set(WIDTH, length, 1);
    m.position.z = -length / 2;
  });
  const panels = ceilingTexture();
  panels.repeat.set(1, length / GAP);
  add(plane, new THREE.MeshBasicMaterial({ map: panels, color: 0xffffff }), (m) => {
    m.rotation.x = Math.PI / 2;
    m.scale.set(WIDTH, length, 1);
    m.position.set(0, HEIGHT, -length / 2);
  });
  for (const side of [-1, 1]) {
    add(plane, paint, (m) => {
      m.rotation.y = (-side * Math.PI) / 2;
      m.scale.set(length, HEIGHT, 1);
      m.position.set((side * WIDTH) / 2, HEIGHT / 2, -length / 2);
    });
    add(mergeGeometries([box(0.1, 0.5, length, 0, 0.25), box(0.16, 0.22, length, 0, HEIGHT - 0.11), box(0.06, 0.08, length, 0, HEIGHT - 1.25)]), trim, (m) => m.position.set(side * (WIDTH / 2 - 0.05), 0, -length / 2));
    add(box(0.14, 0.1, length), metal, (m) => m.position.set(side * 2.9, HEIGHT - 0.12, -length / 2)); // trilho das luzes
  }
  add(plane, paint, (m) => {
    m.rotation.y = Math.PI;
    m.scale.set(WIDTH, HEIGHT, 1);
    m.position.y = HEIGHT / 2;
  });

  // ——— o fundo, com o nome da sala e a porta
  const hole = door ? DOOR : { width: 0, height: 0 };
  const flank = (WIDTH - hole.width) / 2;
  const endWall = (w: number, h: number, x: number, y: number) => {
    const g = new THREE.PlaneGeometry(w, h);
    const uv = g.attributes.uv; // a sombra do canto continua certa em cada pedaço
    for (let i = 0; i < uv.count; i++) uv.setY(i, (y - h / 2 + uv.getY(i) * h) / HEIGHT);
    return g.translate(x, y, 0);
  };
  add(
    mergeGeometries(
      door
        ? [-1, 1].map((s) => endWall(flank, HEIGHT, s * (WIDTH - flank) * 0.5, HEIGHT / 2)).concat(endWall(hole.width, HEIGHT - hole.height, 0, (HEIGHT + hole.height) / 2))
        : [endWall(WIDTH, HEIGHT, 0, HEIGHT / 2)]
    ),
    paint,
    (m) => (m.position.z = -length)
  );
  const signs: THREE.Texture[] = [];
  const sign = (texture: { map: THREE.Texture; ratio: number }, width: number, height: number, place: (m: THREE.Mesh) => void) => {
    signs.push(texture.map);
    const w = Math.min(width, height * texture.ratio);
    const mesh = new THREE.Mesh(plane, new THREE.MeshBasicMaterial({ map: texture.map, transparent: true, depthWrite: false, fog: false }));
    mesh.scale.set(w, w / texture.ratio, 1);
    place(mesh);
    scene.add(mesh);
  };
  sign(signTexture([{ text: title, size: 150, weight: 750 }], dark ? '#f6f1e7' : '#1c2329'), WIDTH - 2.4, door ? 1.9 : 3, (m) => m.position.set(0, door ? (HEIGHT + DOOR.height) / 2 - 0.35 : HEIGHT / 2 + 0.6, -length + 0.03));
  let gate: THREE.Mesh | null = null;
  if (door) {
    const { width: w, height: h } = DOOR;
    add(mergeGeometries([box(0.3, h + 0.3, 0.5, -w / 2 - 0.15, h / 2 + 0.15), box(0.3, h + 0.3, 0.5, w / 2 + 0.15, h / 2 + 0.15), box(w + 0.6, 0.3, 0.5, 0, h + 0.15)]), metal, (m) => (m.position.z = -length));
    // um pedaço da próxima sala, já com a cor dela
    const beyond = new THREE.MeshBasicMaterial({ color: new THREE.Color(door.wall), map: wash, side: THREE.BackSide, fog: false });
    add(box(w + 5, h + 1.6, 7, 0, (h + 1.6) / 2, -3.9), beyond, (m) => (m.position.z = -length));
    add(plane, new THREE.MeshStandardMaterial({ map: wood, color: 0xffe2c0, roughness: 0.5 }), (m) => {
      m.rotation.x = -Math.PI / 2;
      m.scale.set(w + 5, 7, 1);
      m.position.set(0, 0.01, -length - 3.55);
    });
    const light = new THREE.Color(door.wall).getHSL({ h: 0, s: 0, l: 0 }).l > 0.55;
    sign(signTexture([{ text: door.over, size: 52, weight: 500 }, { text: door.name, size: 92, weight: 750 }], light ? '#1c2329' : '#f6f1e7', 640), w - 0.4, 3.6, (m) => m.position.set(0, 4.6, -length - 6.9));
    gate = new THREE.Mesh(new THREE.PlaneGeometry(w, h).translate(0, h / 2, 0), new THREE.MeshBasicMaterial({ visible: false }));
    gate.position.z = -length + 0.1;
    scene.add(gate);
  }

  // ——— bancos no meio do caminho
  const benches = Math.floor((left - 1) / 2);
  if (benches > 0) {
    const parts: [THREE.BufferGeometry, THREE.Material][] = [
      [box(1.9, 0.32, 5, 0, 1.55), new THREE.MeshStandardMaterial({ color: 0x3a2419, roughness: 0.55 })],
      [mergeGeometries([box(1.7, 0.1, 4.8, 0, 1.36), ...[-2.1, 2.1].flatMap((z) => [box(0.1, 1.36, 0.1, -0.75, 0.68, z), box(0.1, 1.36, 0.1, 0.75, 0.68, z)])]), metal],
      [new THREE.PlaneGeometry(3.4, 6.6).rotateX(-Math.PI / 2).translate(0, 0.012, 0), new THREE.MeshBasicMaterial({ map: poolTexture(), color: 0x000000, transparent: true, opacity: 0.5, depthWrite: false })],
    ];
    for (const [geometry, material] of parts) {
      const mesh = new THREE.InstancedMesh(geometry, material, benches);
      for (let i = 0; i < benches; i++) mesh.setMatrixAt(i, new THREE.Matrix4().makeTranslation(0, 0, -(PORCH + (i * 2 + 1.5) * GAP)));
      mesh.frustumCulled = false;
      scene.add(mesh);
    }
  }

  // ——— as camisas
  const dresser = createDresser(renderer);
  const photos = new THREE.TextureLoader().setCrossOrigin('anonymous');
  const items = shirts.map((shirt, i): Item => {
    const side = i < left ? -1 : 1;
    const row = i < left ? i : left - 1 - (i - left);
    const spot = new THREE.Group();
    const z = -(PORCH + (row + 0.5) * GAP);
    spot.position.set((side * WIDTH) / 2, 0, z);
    spot.rotation.y = (-side * Math.PI) / 2;
    const body = new THREE.Group();
    spot.add(body);
    scene.add(spot);
    spot.updateMatrixWorld();
    return { shirt, cup: !!cups[i], spot, body, side, z, out: spring(0), turn: spring(0), twist: { value: 0 }, twistSpeed: 0, asked: false };
  });
  /** A mesma peça repetida em todas as camisas, num desenho só. */
  const everywhere = (geometry: THREE.BufferGeometry, material: THREE.Material) => {
    if (!items.length) return;
    const mesh = new THREE.InstancedMesh(geometry, material, items.length);
    items.forEach((item, i) => mesh.setMatrixAt(i, item.spot.matrixWorld));
    mesh.frustumCulled = false;
    mesh.receiveShadow = true;
    scene.add(mesh);
  };
  const [fw, fh] = [4.3, 4.9];
  everywhere(new THREE.PlaneGeometry(fw, fh).translate(0, CENTER, 0.05), new THREE.MeshStandardMaterial({ color: tone.clone().lerp(new THREE.Color(dark ? 0xffffff : 0x6e675b), dark ? 0.07 : 0.12), roughness: 0.95 }));
  everywhere(
    mergeGeometries([
      ...[-1, 1].map((s) => box(0.06, fh + 0.06, 0.2, (s * fw) / 2, CENTER, 0.1)),
      ...[-1, 1].map((s) => box(fw + 0.06, 0.06, 0.2, 0, CENTER + (s * fh) / 2, 0.1)),
      new THREE.CylinderGeometry(0.035, 0.035, 0.75, 10).rotateX(Math.PI / 2).translate(0, NECK + 0.38, 0.38), // o gancho
    ]),
    brass
  );
  everywhere(new THREE.CylinderGeometry(0.15, 0.19, 0.62, 14).rotateX(-0.55).translate(0, HEIGHT - 0.5, WIDTH / 2 - 2.9), metal);
  const glow = new THREE.MeshBasicMaterial({ map: poolTexture(), color: 0xffe9cc, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0 });
  const shine = glow.clone();
  everywhere(new THREE.PlaneGeometry(6.6, 8).translate(0, CENTER + 0.5, 0.03), glow);
  everywhere(new THREE.PlaneGeometry(5, 3.4).rotateX(-Math.PI / 2).translate(0, 0.012, 1.7), shine); // reflexo no piso encerado
  for (const item of items) {
    const { shirt } = item;
    const plaque = new THREE.Mesh(plane, new THREE.MeshStandardMaterial({ map: plaqueTexture(shirt.name, [shirt.team, shirt.year].filter(Boolean).join(', ')), roughness: 0.8 }));
    plaque.scale.set(1.05, 0.7, 1);
    plaque.position.set(fw / 2 + 0.72, CENTER - fh / 2 + 0.36, 0.05);
    plaque.receiveShadow = true;
    item.spot.add(plaque);
  }

  // a taça fica numa prateleira de vidro à direita da moldura, em cima da plaquinha
  let cupMetals: ReturnType<typeof createCupKit> | null = null;
  let studio: THREE.WebGLRenderTarget | null = null;
  if (cups.some(Boolean)) {
    studio = cupStudio(renderer);
    const kit = (cupMetals = createCupKit(studio.texture));
    const glass = new THREE.MeshStandardMaterial({ color: 0xcfe6e8, roughness: 0.1, transparent: true, opacity: 0.55 });
    const shelf = box(1.16, 0.07, 0.8, 0, -0.035, 0.42);
    const brackets = mergeGeometries([-0.42, 0.42].map((x) => box(0.05, 0.07, 0.7, x, -0.1, 0.36)));
    items.forEach((item, i) => {
      const win = cups[i];
      if (!win) return;
      const stand = new THREE.Group();
      stand.position.set(fw / 2 + CUP_ASIDE, CENTER - 0.75, 0);
      const cup = createCup(win, kit);
      cup.position.z = 0.46;
      stand.add(new THREE.Mesh(shelf, glass), new THREE.Mesh(brackets, brass), cup);
      item.spot.add(stand);
    });
  }

  const lamps = Array.from({ length: Math.min(items.length, matchMedia('(pointer: coarse)').matches ? 3 : 5) }, (): Lamp => {
    const light = new THREE.SpotLight(0xfff1de, 0, 0, 0.5, 0.85, 2);
    light.castShadow = true;
    light.shadow.mapSize.set(1024, 1024);
    light.shadow.camera.near = 2;
    light.shadow.camera.far = 12;
    light.shadow.normalBias = 0.03;
    light.shadow.radius = 5;
    light.shadow.autoUpdate = false;
    scene.add(light, light.target);
    return { light, item: null, power: spring(0) };
  });

  // ——— quem visita
  const view = { x: spring(0), z: spring(-1), yaw: spring(0), pitch: spring(0), right: spring(0), bottom: spring(0) };
  const lights = spring(still ? 1 : 0);
  const size = { w: 0, h: 0 };
  let at: Stop | 'door' = start;
  let front: Stop = start;
  let opened: Item | null = null;
  let leaving = 0;
  let disposed = false;
  let frame = 0;
  let previous = 0;
  let frames = 0;

  /** De que distância a camisa cabe no pedaço livre da tela. */
  function reach() {
    const half = Math.tan(THREE.MathUtils.degToRad(FOV / 2)) * 2;
    const free = (total: number, covered: number) => total / Math.max(total * 0.3, total - covered);
    const [tall, wide] = opened ? [4.3, 3.7] : [5.9, typeof at === 'number' && items[at].cup ? 6.1 : 4.9];
    return clamp(Math.max((tall * free(size.h, view.bottom.goal)) / half, (wide * free(size.w, view.right.goal)) / (half * camera.aspect)), 5, WIDTH - 1.6);
  }
  function stand() {
    if (!size.w) return;
    if (typeof at === 'number') {
      const item = items[at];
      view.x.goal = item.side * (WIDTH / 2 - reach() - (item === opened ? 1.7 : 0.4));
      view.z.goal = item.z + (item.cup && item !== opened ? item.side * 0.55 : 0); // com taça, o meio é entre as duas
      view.yaw.goal = nearest((-item.side * Math.PI) / 2, view.yaw.goal);
      view.pitch.goal = Math.atan2(CENTER - EYE, 7);
    } else if (at === 'entrance') {
      Object.assign(view.x, { goal: 0 });
      view.z.goal = -1;
      view.yaw.goal = nearest(0, view.yaw.goal);
      view.pitch.goal = 0.02;
    } else if (at === 'door') {
      view.x.goal = 0;
      view.z.goal = -length + (leaving ? -2 : 8);
      view.yaw.goal = nearest(0, view.yaw.goal);
      view.pitch.goal = 0.03;
    }
  }
  /** Andando solto: qual camisa está na frente dos olhos. */
  function lookAround() {
    let best: Stop = null;
    let closest = 0.42;
    items.forEach((item, i) => {
      const [dx, dz] = [item.spot.position.x - view.x.goal, item.z - view.z.goal];
      if (Math.hypot(dx, dz) > 13.5) return;
      const angle = Math.abs(nearest(Math.atan2(-dx, -dz), view.yaw.goal) - view.yaw.goal);
      if (angle < closest) [best, closest] = [i, angle];
    });
    show(best);
  }
  function show(stop: Stop) {
    if (stop === front) return;
    front = stop;
    events.onStop(stop);
  }
  /** Um passo na direção do olhar. */
  function stroll(by: number) {
    if (opened) return;
    at = null;
    moveTo(view.x.goal - Math.sin(view.yaw.goal) * by, view.z.goal - Math.cos(view.yaw.goal) * by);
  }
  function moveTo(x: number, z: number) {
    view.x.goal = clamp(x, -WIDTH / 2 + 3, WIDTH / 2 - 3);
    view.z.goal = clamp(z, -length + 3, -1);
    lookAround();
    wake();
  }

  function measure() {
    const [w, h] = [pane.clientWidth, pane.clientHeight];
    if (!w || !h) return;
    const first = !size.w;
    Object.assign(size, { w, h });
    renderer.setSize(w, h);
    camera.aspect = w / h;
    stand();
    if (first) for (const s of Object.values(view)) s.value = s.goal;
    wake();
  }

  /** Veste as camisas de perto, três por vez, e guarda as que ficaram pra trás. */
  let dressing = 0;
  function dressNear() {
    if (disposed || !size.w) return;
    const away = (item: Item) => Math.min(Math.abs(item.z - view.z.value), Math.abs(item.z - view.z.goal));
    for (const item of items)
      if (item.asked && item.body.children.length && away(item) > 58) {
        undress(item);
        item.asked = false;
      }
    while (dressing < 3) {
      const [next] = items.filter((item) => !item.asked && away(item) < 46).sort((a, b) => away(a) - away(b));
      if (!next) break;
      next.asked = true;
      dressing++;
      void dress(next).finally(() => {
        dressing--;
        if (!dressing) lights.goal = 1; // as luzes acendem com as primeiras já na parede
        for (const lamp of lamps) if (lamp.item === next) lamp.light.shadow.needsUpdate = true;
        dressNear();
        wake();
      });
    }
  }
  async function dress(item: Item) {
    const { shirt, body } = item;
    if (shirt.model3d || !shirt.thumb) return void (await dresser.dress(body, shirt, item.twist));
    // sem 3D, a foto vai emoldurada
    const map = await photos.loadAsync(mediaUrl(shirt.thumb)).catch(() => null);
    if (disposed || !map) return void map?.dispose();
    map.colorSpace = THREE.SRGBColorSpace;
    const ratio = map.image.width / map.image.height;
    const h = Math.min(3.7, 3.2 / ratio);
    const picture = new THREE.Mesh(new THREE.PlaneGeometry(h * ratio, h), new THREE.MeshStandardMaterial({ map, roughness: 0.7 }));
    const mount = new THREE.Mesh(box(h * ratio + 0.4, h + 0.4, 0.08, 0, 0, -0.05), new THREE.MeshStandardMaterial({ color: 0xf8f6f1, roughness: 0.9 }));
    for (const mesh of [picture, mount]) {
      mesh.position.y = CENTER - NECK;
      mesh.castShadow = mesh.receiveShadow = true;
      body.add(mesh);
    }
  }
  function undress(item: Item) {
    if (item.shirt.model3d || !item.shirt.thumb) return dresser.undress(item.body);
    disposeTree(item.body);
    item.body.clear();
  }
  const lateLights = window.setTimeout(() => {
    lights.goal = 1;
    wake();
  }, 2500);

  /** São poucas lâmpadas: elas acendem nas camisas mais perto de quem olha. */
  function aimLamps() {
    const rank = (item: Item) => {
      const [dx, dz] = [item.spot.position.x - view.x.value, item.z - view.z.value];
      const ahead = (-Math.sin(view.yaw.value) * dx - Math.cos(view.yaw.value) * dz) / (Math.hypot(dx, dz) || 1);
      return Math.hypot(dx, dz) * (1.6 - ahead) - (typeof at === 'number' && items[at] === item ? 100 : 0);
    };
    const wanted = [...items].sort((a, b) => rank(a) - rank(b)).slice(0, lamps.length);
    for (const lamp of lamps) lamp.power.goal = lamp.item && wanted.includes(lamp.item) ? 1 : 0;
    for (const item of wanted) {
      if (lamps.some((l) => l.item === item)) continue;
      const lamp = lamps.find((l) => !l.item || (!l.power.goal && (still || l.power.value < 0.06)));
      if (!lamp) continue;
      Object.assign(lamp, { item, power: { value: 0, speed: 0, goal: 1 } });
      lamp.light.position.set(item.side * 2.9, HEIGHT - 0.6, item.z + 0.5);
      lamp.light.target.position.set(item.side * (WIDTH / 2 - 0.6), CENTER - 0.1, item.z);
      lamp.light.shadow.needsUpdate = true;
    }
  }

  const resolution = adaptiveResolution(renderer, () => draw());
  function draw() {
    camera.position.set(view.x.value, EYE, view.z.value);
    camera.rotation.set(view.pitch.value, view.yaw.value, 0);
    camera.setViewOffset(size.w, size.h, view.right.value / 2, view.bottom.value / 2, size.w, size.h);
    const on = lights.value;
    scene.environmentIntensity = 0.08 + 0.42 * on;
    if (cupMetals) dimCups(cupMetals, 0.15 + 0.75 * on);
    sun.intensity = 0.2 + 1.35 * on;
    glow.opacity = (dark ? 0.2 : 0.1) * on;
    shine.opacity = 0.13 * on;
    for (const lamp of lamps) lamp.light.intensity = 165 * on * lamp.power.value;
    for (const item of items) {
      item.body.position.set(0, NECK, 0.62 + 1.75 * item.out.value);
      item.body.rotation.y = item.turn.value;
      item.body.visible = Math.abs(item.z - view.z.value) < 60;
    }
    renderer.shadowMap.needsUpdate = true; // cada luz só refaz a sua se pedir
    renderer.render(scene, camera);
  }
  function advance(dt: number) {
    let moving = step(lights, 9, 6, dt);
    for (const s of [view.x, view.z]) moving += step(s, 9, 6, dt);
    for (const s of [view.yaw, view.pitch]) moving += step(s, 16, 8, dt) * 4;
    for (const s of [view.right, view.bottom]) moving += step(s, 26, 10, dt) / 60;
    for (const lamp of lamps) if (lamp.item) moving += step(lamp.power, 30, 11, dt);
    for (const item of items) {
      const before = item.turn.speed;
      let energy = step(item.turn, 34, 9, dt) + step(item.out, 22, 9, dt);
      const push = clamp((item.turn.speed - before) / dt, -40, 40);
      item.twistSpeed += (-item.twist.value * 60 - item.twistSpeed * 5 - push * 0.5) * dt;
      item.twist.value = clamp(item.twist.value + item.twistSpeed * dt, -0.5, 0.5);
      energy += Math.abs(item.twist.value) + Math.abs(item.twistSpeed);
      if (energy < 0.004) continue;
      moving += energy;
      for (const lamp of lamps) if (lamp.item === item) lamp.light.shadow.needsUpdate = true;
    }
    return moving;
  }
  function tick(now: number) {
    if (frames++) resolution.pace(now - previous);
    const elapsed = clamp((now - previous) / 1000, 0.004, 0.2);
    previous = now;
    const steps = Math.ceil(elapsed / 0.024);
    let moving = 0;
    for (let i = 0; i < steps; i++) moving = advance(elapsed / steps);
    aimLamps();
    dressNear();
    draw();
    const going = moving > 0.012;
    frame = going ? requestAnimationFrame(tick) : 0; // parado, não gasta bateria
    if (!going) resolution.rest();
  }
  function settle() {
    frame = 0;
    for (const s of [...Object.values(view), lights, ...items.flatMap((i) => [i.out, i.turn])]) Object.assign(s, { value: s.goal, speed: 0 });
    aimLamps();
    for (const lamp of lamps) {
      lamp.power.value = lamp.power.goal;
      lamp.light.shadow.needsUpdate = true;
    }
    dressNear();
    draw();
  }
  function wake() {
    if (disposed || frame || !size.w) return;
    resolution.start();
    frames = 0;
    previous = performance.now();
    frame = requestAnimationFrame(still ? settle : tick);
  }

  // ——— mouse e dedo: arrastar olha em volta (ou gira a camisa aberta), clicar anda
  const picks = items.map((item, i) => {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(fw, fh).translate(0, CENTER, 0.7), new THREE.MeshBasicMaterial({ visible: false }));
    mesh.userData.index = i;
    item.spot.add(mesh);
    return mesh;
  });
  const ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const marker = new THREE.Mesh(new THREE.RingGeometry(0.34, 0.44, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xfff3dd, transparent: true, opacity: 0.75, depthWrite: false }));
  marker.position.y = 0.03;
  marker.visible = false;
  scene.add(marker);
  const ray = new THREE.Raycaster();
  function hit(e: PointerEvent): { shirt: number } | 'door' | THREE.Vector3 | null {
    const rect = canvas.getBoundingClientRect();
    camera.updateMatrixWorld();
    ray.setFromCamera(new THREE.Vector2(((e.clientX - rect.left) / rect.width) * 2 - 1, 1 - ((e.clientY - rect.top) / rect.height) * 2), camera);
    const [first] = ray.intersectObjects(gate ? [...picks, gate] : picks);
    if (first) return first.object === gate ? 'door' : { shirt: first.object.userData.index as number };
    const point = ray.ray.intersectPlane(ground, new THREE.Vector3());
    return point && Math.abs(point.x) < WIDTH / 2 && point.z < 0 && point.z > -length ? point : null;
  }
  let drag: { x: number; y: number; moved: boolean } | null = null;
  const onDown = (e: PointerEvent) => {
    if (!e.isPrimary || e.button) return;
    drag = { x: e.clientX, y: e.clientY, moved: false };
    canvas.setPointerCapture(e.pointerId);
  };
  const onMove = (e: PointerEvent) => {
    if (!e.isPrimary) return;
    if (!drag) {
      if (e.pointerType !== 'mouse') return;
      const target = opened ? null : hit(e);
      const spot = target instanceof THREE.Vector3 ? target : null;
      canvas.style.cursor = opened ? 'grab' : target ? 'pointer' : 'grab';
      if (!spot && !marker.visible) return;
      marker.visible = !!spot;
      if (spot) marker.position.set(clamp(spot.x, -WIDTH / 2 + 3, WIDTH / 2 - 3), 0.03, clamp(spot.z, -length + 3, -1));
      if (!frame) draw();
      return;
    }
    const [dx, dy] = [e.clientX - drag.x, e.clientY - drag.y];
    if (!drag.moved && Math.hypot(dx, dy) < 6) return;
    Object.assign(drag, { x: e.clientX, y: e.clientY, moved: true });
    canvas.style.cursor = 'grabbing';
    marker.visible = false;
    if (opened) opened.turn.goal += dx * 0.011;
    else {
      const turn = THREE.MathUtils.degToRad(FOV) / size.h;
      view.yaw.goal += dx * turn * 1.25;
      view.pitch.goal = clamp(view.pitch.goal + dy * turn, -0.6, 0.6);
      if (typeof at !== 'number') lookAround();
      else if (Math.abs(nearest((-items[at].side * Math.PI) / 2, view.yaw.goal) - view.yaw.goal) > 0.6) {
        at = null; // virou pra outro lado: não está mais diante dela
        lookAround();
      }
    }
    wake();
  };
  const onUp = (e: PointerEvent) => {
    const was = drag;
    drag = null;
    if (!was || was.moved || e.type === 'pointercancel' || opened) return;
    const target = hit(e);
    if (target === 'door') museum.go('door');
    else if (target instanceof THREE.Vector3) {
      at = null;
      moveTo(target.x, target.z);
    } else if (target) {
      if (target.shirt === front) events.onOpen(target.shirt);
      else museum.go(target.shirt);
    }
  };
  const onLeave = () => {
    if (!marker.visible) return;
    marker.visible = false;
    if (!frame) draw();
  };
  const onWheel = (e: WheelEvent) => {
    e.preventDefault();
    stroll(clamp(-e.deltaY * (e.deltaMode ? 30 : 1), -160, 160) * 0.011);
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.target !== pane.parentElement) return;
    const by = { ArrowUp: 2, w: 2, W: 2, ArrowDown: -2, s: -2, S: -2 }[e.key];
    if (!by) return;
    e.preventDefault();
    stroll(by);
  };
  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('pointermove', onMove);
  canvas.addEventListener('pointerup', onUp);
  canvas.addEventListener('pointercancel', onUp);
  canvas.addEventListener('pointerleave', onLeave);
  canvas.addEventListener('wheel', onWheel, { passive: false });
  pane.parentElement!.addEventListener('keydown', onKey);
  const resize = new ResizeObserver(measure);
  resize.observe(pane);

  const museum: Museum = {
    go(stop) {
      museum.open(null);
      if (stop === 'door') {
        if (leaving || !door) return;
        leaving = window.setTimeout(events.onDoor, still ? 0 : 1000);
      }
      at = stop;
      stand();
      show(stop === 'door' ? null : stop);
      wake();
    },
    open(index) {
      const item = index === null ? null : items[index];
      if (item === opened) return;
      if (opened) {
        opened.out.goal = 0;
        opened.turn.value -= Math.round(opened.turn.value / (Math.PI * 2)) * Math.PI * 2;
        opened.turn.goal = 0;
      }
      opened = item;
      if (item) {
        at = index;
        item.out.goal = 1;
        show(index);
      }
      marker.visible = false;
      stand();
      wake();
    },
    turn() {
      if (!opened) return;
      opened.turn.goal = (Math.round(opened.turn.goal / Math.PI) + 1) * Math.PI;
      wake();
    },
    inset(right, bottom) {
      if (right === view.right.goal && bottom === view.bottom.goal) return;
      view.right.goal = right;
      view.bottom.goal = bottom;
      stand();
      wake();
    },
    dispose() {
      disposed = true;
      clearTimeout(lateLights);
      clearTimeout(leaving);
      resolution.stop();
      cancelAnimationFrame(frame);
      resize.disconnect();
      pane.parentElement?.removeEventListener('keydown', onKey);
      dresser.dispose();
      disposeTree(scene);
      for (const lamp of lamps) lamp.light.dispose();
      for (const map of signs) map.dispose();
      environment.dispose();
      studio?.dispose();
      pmrem.dispose();
      renderer.dispose();
      canvas.remove();
    },
  };
  return museum;
}
