import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { ShirtSummary } from '@/types';
import { mediaUrl } from '@/utils/api';
import { buildRail, hangerGeometry, RAIL_Y, UNIT, type ShirtShape } from './buildShirt';
import { closetMaterial, disposeTree, type Twist } from './cloth';
import { GENERIC_SHAPE } from './genericShape';
import { createPanelMaker, type Panels } from './panels';

/**
 * Guarda-roupa: as camisas penduradas de lado num trilho. A apontada se vira um
 * pouco, e a escolhida sai do trilho, vem pra frente e pode ser girada.
 */
interface Options {
  /** Reduz o movimento: tudo vai direto pro lugar. */
  still: boolean;
  onHover: (index: number | null) => void;
  onSelect: (index: number) => void;
  onReady: () => void;
}

const IN_FRONT = 1; // camada desenhada por cima do escurecimento
const SIDEWAYS = -1.12;
const GAP = { min: 0.5, max: 1.15 };
const VIEW_HEIGHT = 3.9;
const CENTER_Y = -1.36;

interface Spring {
  value: number;
  speed: number;
  goal: number;
}
const spring = (value: number): Spring => ({ value, speed: 0, goal: value });
/** Avança a mola e devolve o quanto ela ainda está se mexendo. */
function step(s: Spring, stiffness: number, damping: number, dt: number) {
  s.speed += ((s.goal - s.value) * stiffness - s.speed * damping) * dt;
  s.value += s.speed * dt;
  return Math.abs(s.speed) + Math.abs(s.goal - s.value);
}

interface Item {
  shirt: ShirtSummary;
  pivot: THREE.Group;
  body: THREE.Group;
  x: Spring;
  y: Spring;
  z: Spring;
  yaw: Spring;
  puff: Spring; // espremida no armário, cheia do lado de fora
  size: Spring;
  twist: Twist;
  twistSpeed: number;
  width: number;
  asked: boolean;
  sharp: boolean; // com as texturas e a malha completas
}

/** Fundo de madeira em tábuas, desenhado uma vez. */
function woodTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  const plank = 128;
  for (let p = 0; p < 8; p++) {
    ctx.fillStyle = `hsl(${24 + (p % 3)} 27% ${25 + ((p * 5) % 4)}%)`;
    ctx.fillRect(p * plank, 0, plank, 512);
    for (let i = 0; i < 46; i++) {
      const x = p * plank + ((i * 37 + p * 53) % plank);
      ctx.strokeStyle = `rgba(${i % 2 ? '255,220,180' : '0,0,0'},${0.025 + (i % 5) * 0.012})`;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.bezierCurveTo(x + 5 * Math.sin(i), 170, x - 6 * Math.cos(i * 2), 340, x + 3 * Math.sin(i * 3), 512);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(0,0,0,.42)';
    ctx.fillRect(p * plank, 0, 2, 512);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  return texture;
}

export function createWardrobe(pane: HTMLElement, shirts: ShirtSummary[], { still, onHover, onSelect, onReady }: Options) {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.autoUpdate = false; // ver draw()
  renderer.autoClear = false;
  const canvas = renderer.domElement;
  pane.prepend(canvas);

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  const environment = pmrem.fromScene(new RoomEnvironment(), 0.04);
  scene.environment = environment.texture;
  scene.environmentIntensity = 0.5;
  const light = new THREE.DirectionalLight(0xfff6ea, 1.7);
  light.position.set(-1.6, 2.6, 5);
  light.castShadow = true;
  light.shadow.mapSize.set(1024, 1024);
  light.shadow.normalBias = 0.03;
  light.shadow.radius = 3;
  light.layers.enable(IN_FRONT);
  scene.add(light, light.target);

  const camera = new THREE.PerspectiveCamera(26, 1, 0.1, 60);
  const loader = new THREE.ImageBitmapLoader().setOptions({ imageOrientation: 'flipY', premultiplyAlpha: 'none' });
  const view = { width: 6, height: VIEW_HEIGHT };

  // o móvel: fundo, prateleira de cima e base
  const wood = woodTexture();
  const back = new THREE.Mesh(new THREE.PlaneGeometry(64, 8), new THREE.MeshStandardMaterial({ map: wood, roughness: 0.8 }));
  wood.repeat.set(64 / 5, 1);
  back.position.set(0, -1.4, -1.5);
  const board = new THREE.MeshStandardMaterial({ color: 0x4a3425, roughness: 0.7 });
  const shelf = new THREE.Mesh(new THREE.BoxGeometry(64, 0.09, 1.9), board);
  shelf.position.set(0, 0.72, -0.6);
  const floor = new THREE.Mesh(new THREE.BoxGeometry(64, 0.1, 2.4), board);
  floor.position.set(0, -3.36, -0.4);
  for (const part of [back, shelf, floor]) part.receiveShadow = true;
  scene.add(back, shelf, floor, buildRail());
  const dim = new THREE.Mesh(
    new THREE.PlaneGeometry(90, 30),
    new THREE.MeshBasicMaterial({ color: 0x0b0806, transparent: true, opacity: 0, depthTest: false, depthWrite: false })
  );
  dim.position.z = 2;
  scene.add(dim);
  const dimming = spring(0);

  const panelMaker = createPanelMaker();
  // o volume calculado fica guardado: é leve, e a camisa pode sair e voltar pra cena
  const panels = new Map<string, Promise<Panels>>();
  const panelsOf = (id: string, shape: ShirtShape, light: boolean) => {
    const key = `${id}${light}`;
    if (!panels.has(key)) panels.set(key, panelMaker.make(shape, light));
    return panels.get(key)!;
  };
  const steel = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35, metalness: 0.2 });

  const items = shirts.map((shirt): Item => {
    const pivot = new THREE.Group();
    const body = new THREE.Group();
    body.position.y = -RAIL_Y;
    pivot.add(body);
    scene.add(pivot);
    return {
      shirt, pivot, body, x: spring(0), y: spring(0), z: spring(0), yaw: spring(SIDEWAYS), puff: spring(0.6), size: spring(1),
      twist: { value: 0 }, twistSpeed: 0, width: 2.6, asked: false, sharp: false,
    };
  });

  let hovered: number | null = null;
  let selected: number | null = null;
  let turning = 0; // giro que a pessoa deu na camisa escolhida
  const scroll = spring(0);
  let disposed = false;
  let frame = 0;
  let previous = 0;

  const base = (item: Item) => mediaUrl(`/uploads/3d/${item.shirt.id}`);
  /** Decodifica fora da página e manda pra placa de vídeo uma textura por quadro. */
  const uploads: (() => void)[] = [];
  let uploading = 0;
  function uploadNext() {
    uploads.shift()?.();
    uploading = uploads.length ? requestAnimationFrame(uploadNext) : 0;
  }
  const loadTexture = async (url: string) => {
    const texture = new THREE.Texture(await loader.loadAsync(url));
    texture.flipY = false; // já vem virada do carregador
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 4;
    texture.needsUpdate = true;
    await new Promise<void>((resolve) => {
      uploads.push(() => {
        if (!disposed) renderer.initTexture(texture);
        resolve();
      });
      uploading ||= requestAnimationFrame(uploadNext);
    });
    return texture;
  };
  const shapes = new Map<Item, ShirtShape>();

  let queued = false;
  function queueLayout() {
    if (queued) return;
    queued = true;
    queueMicrotask(() => {
      queued = false;
      if (disposed) return;
      layout();
      wake();
    });
  }

  /** Veste a camisa no cabide. Sem modelo próprio, usa o molde comum na cor da foto. */
  async function dress(item: Item) {
    let shape = shapes.get(item) ?? GENERIC_SHAPE;
    let textures: THREE.Texture[] = [];
    if (item.shirt.model3d)
      try {
        if (!shapes.has(item)) {
          const res = await fetch(`${base(item)}/shape.json`, { cache: 'no-cache' });
          if (!res.ok) throw new Error(String(res.status));
          shape = (await res.json()) as ShirtShape;
        }
        textures = await Promise.all(['front_s', 'back_s'].map((n) => loadTexture(`${base(item)}/${n}.webp?v=${shape.version}`)));
        shapes.set(item, shape);
      } catch {
        // arquivo faltando ou sem rede: fica com o molde comum
        shape = GENERIC_SHAPE;
      }
    const geometry = disposed ? null : await panelsOf(shapes.has(item) ? item.shirt.id : 'comum', shape, true).catch(() => null);
    if (disposed || !geometry) return textures.forEach((texture) => texture.dispose());
    const color = new THREE.Color(item.shirt.color ?? '#8c9aa5');
    geometry.forEach((panel, i) => {
      const material = closetMaterial(textures[i] ?? null, textures[1] ?? null, item.twist);
      if (!textures.length) material.color.copy(color);
      const mesh = new THREE.Mesh(panel, material);
      mesh.name = i ? 'back' : 'front';
      mesh.castShadow = mesh.receiveShadow = true;
      item.body.add(mesh);
    });
    item.body.add(new THREE.Mesh(hangerGeometry(shape.curves.shoulder.at(-1)!), steel));
    item.width = shape.frame[0] * 2 * UNIT;
    if (items[selected ?? -1] === item) {
      item.pivot.traverse((o) => o.layers.set(IN_FRONT));
      void sharpen(item);
    }
    queueLayout();
  }

  type Cloth = THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  const clothOf = (item: Item) => ['front', 'back'].map((name) => item.body.getObjectByName(name) as Cloth | undefined);

  /** Longe da vista, devolve a memória da placa de vídeo. */
  function undress(item: Item) {
    for (const mesh of item.body.children as Cloth[]) {
      if (mesh.material === (steel as THREE.Material)) mesh.geometry.dispose();
      else {
        mesh.geometry.dispose(); // o cálculo fica; só sai da placa
        mesh.material.map?.dispose();
        mesh.userData.light?.dispose();
        if (mesh.userData.light) mesh.material.userData.inner.value?.dispose();
        mesh.material.dispose();
      }
    }
    item.body.clear();
    item.asked = item.sharp = false;
  }

  /** De perto, troca as texturas e a malha leves pelas completas. */
  async function sharpen(item: Item) {
    const shape = shapes.get(item);
    if (!shape || item.sharp || !item.body.children.length) return;
    item.sharp = true;
    try {
      const [geometry, ...textures] = await Promise.all([
        panelsOf(item.shirt.id, shape, false),
        ...['front', 'back', 'inner'].map((name) => loadTexture(`${base(item)}/${name}.webp?v=${shape.version}`)),
      ]);
      const cloth = clothOf(item);
      // guardada antes de terminar de carregar: não precisa mais
      if (disposed || items[selected ?? -1] !== item || !cloth[0]) {
        item.sharp = false;
        return textures.forEach((texture) => texture.dispose());
      }
      // dois pedidos seguidos da mesma camisa: o primeiro já valeu
      if (cloth[0].userData.light) return textures.forEach((texture) => texture.dispose());
      cloth.forEach((mesh, i) => {
        mesh!.geometry = geometry[i];
        mesh!.userData.light = mesh!.material.map;
        mesh!.material.map = textures[i];
        Object.assign(mesh!.material.userData, { lining: mesh!.material.userData.inner.value });
        mesh!.material.userData.inner.value = textures[2];
        mesh!.material.userData.fade.value = 0;
      });
      wake();
    } catch {
      item.sharp = false;
    }
  }

  /** De volta ao trilho, a camisa fica leve de novo. */
  async function soften(item: Item) {
    if (!item.sharp) return;
    const light = await panelsOf(item.shirt.id, shapes.get(item)!, true);
    if (disposed || !item.sharp || items[selected ?? -1] === item) return;
    item.sharp = false;
    clothOf(item).forEach((mesh, i) => {
      if (!mesh?.userData.light) return;
      mesh.material.map?.dispose();
      mesh.material.map = mesh.userData.light;
      mesh.material.userData.inner.value.dispose();
      mesh.material.userData.inner.value = mesh.material.userData.lining;
      mesh.material.userData.fade.value = 0.3;
      mesh.userData.light = null;
      mesh.geometry.dispose();
      mesh.geometry = light[i];
    });
    wake();
  }

  /** Poucas por vez, começando pelo meio da vista. */
  let dressing = 0;
  function dressNext() {
    if (disposed || dressing >= 3) return;
    let next: Item | null = null;
    let nearest = view.width / 2 + 2.5;
    items.forEach((item, i) => {
      const distance = Math.abs(slot(i) - scroll.goal);
      if (item.asked || distance >= nearest) return;
      nearest = distance;
      next = item;
    });
    if (!next) return;
    (next as Item).asked = true;
    dressing++;
    void dress(next).finally(() => {
      dressing--;
      dressNext();
    });
    dressNext();
  }

  const gap = () => THREE.MathUtils.clamp((view.width * 0.8) / Math.max(1, items.length), GAP.min, GAP.max);
  const slot = (i: number) => (i - (items.length - 1) / 2) * gap();
  const scrollLimit = () => Math.max(0, ((items.length - 1) * gap() - view.width) / 2 + 0.75);
  const roomForCard = () => pane.clientWidth >= 720;

  /** Diz pra onde cada camisa deve ir; as molas fazem o caminho. */
  function layout() {
    scroll.goal = THREE.MathUtils.clamp(scroll.goal, -scrollLimit(), scrollLimit());
    const active = selected ?? hovered;
    items.forEach((item, i) => {
      const out = i === selected;
      const near = i === hovered && selected === null;
      const away = active === null || i === active ? 0 : Math.sign(i - active) * (selected === null ? 0.42 : 0.12);
      item.x.goal = out ? scroll.goal + (roomForCard() ? -view.width * 0.14 : 0) : slot(i) + away;
      item.y.goal = out ? -0.1 : 0;
      item.z.goal = out ? 0.7 : near ? 0.3 : 0;
      item.yaw.goal = out ? 0.3 + turning : near ? -0.5 : SIDEWAYS;
      item.puff.goal = out ? 1 : near ? 0.8 : 0.6;
      item.size.goal = out ? Math.min(roomForCard() ? 0.98 : 0.8, (view.width * 0.84) / item.width) : 1;
      // só veste o que está perto de aparecer
      const distance = Math.abs(slot(i) - scroll.goal) - view.width / 2;
      if (item.asked && distance > 7 && item.body.children.length) undress(item);
    });
    dressNext();
    dimming.goal = selected === null ? 0 : 0.62;
  }

  // Se os quadros demoram, desenha menor durante o movimento e volta à nitidez
  // cheia depois de um instante parada. São só dois tamanhos: trocar custa caro.
  const sharpest = Math.min(devicePixelRatio, 2);
  const lighter = Math.max(0.6, sharpest * 0.6);
  renderer.setPixelRatio(sharpest);
  let slow = 0;
  let struggling = false;
  let resting = 0;
  function pace(ms: number) {
    slow += (Math.min(ms, 50) - slow) * 0.12; // média móvel: um engasgo só não conta
    if (struggling || slow < 26) return;
    struggling = true;
    renderer.setPixelRatio(lighter);
  }
  function sharpenView() {
    if (disposed || frame || renderer.getPixelRatio() === sharpest) return;
    renderer.setPixelRatio(sharpest);
    draw(true);
  }

  let drawn = 0;
  function draw(final = false) {
    // a sombra acompanha em quadros alternados; parada, sai exata
    if (final || drawn++ % 2 === 0) renderer.shadowMap.needsUpdate = true;
    camera.position.x = scroll.value;
    light.position.x = scroll.value - 1.6;
    light.target.position.set(scroll.value, -1.2, 0);
    dim.position.x = scroll.value;
    dim.material.opacity = dimming.value;
    for (const item of items) {
      item.pivot.position.set(item.x.value, RAIL_Y + item.y.value, item.z.value);
      item.pivot.rotation.y = item.yaw.value;
      item.pivot.scale.set(item.size.value, item.size.value, item.size.value * item.puff.value);
      item.pivot.visible = Math.abs(item.x.value - scroll.value) < view.width * 0.5 + 2;
    }
    renderer.clear();
    camera.layers.set(0);
    renderer.render(scene, camera);
    if (selected !== null) {
      renderer.shadowMap.needsUpdate = false;
      renderer.clearDepth();
      camera.layers.set(IN_FRONT);
      renderer.render(scene, camera);
    }
  }

  function tick(now: number) {
    if (frames++) pace(now - previous);
    // quadro demorado vira vários passos curtos: a animação segue o tempo real
    const elapsed = THREE.MathUtils.clamp((now - previous) / 1000, 0.004, 0.2);
    previous = now;
    const steps = Math.ceil(elapsed / 0.032);
    let moving = 0;
    for (let i = 0; i < steps; i++) moving = advance(elapsed / steps);
    const going = moving > 0.015 || !!drag?.moved;
    draw(!going);
    frame = going ? requestAnimationFrame(tick) : 0; // parado, não gasta bateria
    if (!going) resting = window.setTimeout(sharpenView, 500);
  }
  /** Anda um passo com todas as molas e devolve o quanto ainda há de movimento. */
  function advance(dt: number) {
    let moving = step(scroll, 60, 15, dt) + step(dimming, 40, 13, dt);
    for (const item of items) {
      const before = item.yaw.speed;
      const isOut = items[selected ?? -1] === item;
      let energy = step(item.x, 55, 12, dt) + step(item.z, 48, 11, dt) + step(item.puff, 50, 14, dt) + step(item.size, 50, 14, dt);
      energy += step(item.y, 60, 9, dt) + step(item.yaw, isOut ? 26 : 50, isOut ? 7 : 9, dt);
      // girar e deslizar fazem o tecido balançar
      const push = THREE.MathUtils.clamp((item.yaw.speed - before) / dt, -40, 40);
      item.twistSpeed += (-item.twist.value * 60 - item.twistSpeed * 5 - push * 0.4) * dt;
      item.twist.value = THREE.MathUtils.clamp(item.twist.value + item.twistSpeed * dt, -0.6, 0.6);
      energy += Math.abs(item.twist.value) + Math.abs(item.twistSpeed);
      moving = Math.max(moving, energy);
    }
    return moving;
  }
  function settle() {
    frame = 0;
    for (const item of items) for (const s of [item.x, item.y, item.z, item.yaw, item.puff, item.size]) s.value = s.goal;
    scroll.value = scroll.goal;
    dimming.value = dimming.goal;
    draw(true);
  }
  let frames = 0;
  function wake() {
    if (disposed) return;
    if (frame) return; // vários pedidos no mesmo quadro viram um desenho só
    clearTimeout(resting);
    if (struggling) renderer.setPixelRatio(lighter);
    frames = 0;
    previous = performance.now();
    frame = requestAnimationFrame(still ? settle : tick);
  }

  function hover(index: number | null) {
    if (index === hovered || selected !== null) return;
    hovered = index;
    onHover(index);
    layout();
    wake();
  }
  /** Tira a camisa do trilho, ou guarda de volta com `null`. */
  function select(index: number | null) {
    if (index === selected) return;
    const last = items[selected ?? -1];
    last?.pivot.traverse((o) => o.layers.set(0));
    selected = index;
    if (last) void soften(last);
    turning = 0;
    if (index === null) {
      hovered = null;
      onHover(null);
    } else {
      const item = items[index];
      scroll.goal = THREE.MathUtils.clamp(slot(index), -scrollLimit(), scrollLimit());
      item.pivot.traverse((o) => o.layers.set(IN_FRONT));
      if (!still) item.y.speed = 2.6; // o tranco de desenganchar
      void sharpen(item);
    }
    layout();
    wake();
  }

  /** A posição de descanso decide quem está sob o cursor: assim ninguém foge quando se mexe. */
  const at = (clientX: number, clientY: number) => {
    const box = canvas.getBoundingClientRect();
    const y = (clientY - box.top) / box.height;
    if (y < 0.06 || y > 0.93) return null;
    const x = ((clientX - box.left) / box.width - 0.5) * view.width + scroll.value;
    const i = Math.round(x / gap() + (items.length - 1) / 2);
    return items[i] && Math.abs(slot(i) - x) < Math.max(gap() / 2, 0.55) ? i : null;
  };

  let drag: { id: number; x: number; from: number; moved: boolean } | null = null;
  const onDown = (e: PointerEvent) => {
    drag = { id: e.pointerId, x: e.clientX, from: selected === null ? scroll.goal : turning, moved: false };
    canvas.setPointerCapture(e.pointerId);
    if (selected === null) hover(at(e.clientX, e.clientY));
  };
  const onMove = (e: PointerEvent) => {
    if (drag?.id !== e.pointerId) {
      if (!drag && e.pointerType === 'mouse') hover(at(e.clientX, e.clientY));
      return;
    }
    const dx = e.clientX - drag.x;
    if (!drag.moved && Math.abs(dx) < 6) return;
    drag.moved = true;
    if (selected === null) scroll.goal = drag.from - (dx / pane.clientWidth) * view.width;
    else turning = drag.from + dx * 0.0095;
    layout();
    wake();
  };
  const onUp = (e: PointerEvent) => {
    if (drag?.id !== e.pointerId) return;
    const tapped = !drag.moved && e.type === 'pointerup';
    drag = null;
    const index = at(e.clientX, e.clientY);
    if (tapped && selected === null && index !== null) onSelect(index);
  };
  const onLeave = () => !drag && hover(null);
  const onWheel = (e: WheelEvent) => {
    if (selected !== null || !scrollLimit() || Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return;
    e.preventDefault();
    scroll.goal += e.deltaX * 0.006;
    layout();
    wake();
  };
  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('pointermove', onMove);
  canvas.addEventListener('pointerup', onUp);
  canvas.addEventListener('pointercancel', onUp);
  canvas.addEventListener('pointerleave', onLeave);
  canvas.addEventListener('wheel', onWheel, { passive: false });

  let placed = false;
  const resize = new ResizeObserver(() => {
    const [w, h] = [pane.clientWidth, pane.clientHeight];
    if (!w || !h) return;
    renderer.setSize(w, h);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    view.width = VIEW_HEIGHT * camera.aspect;
    camera.position.set(scroll.value, CENTER_Y, VIEW_HEIGHT / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))));
    const reach = view.width / 2 + 2;
    Object.assign(light.shadow.camera, { left: -reach, right: reach, top: 2.4, bottom: -3.4, near: 1, far: 12 });
    light.shadow.camera.updateProjectionMatrix();
    if (!placed) scroll.goal = scroll.value = -scrollLimit(); // começa pela mais recente
    layout();
    if (!placed) items.forEach((item) => (item.x.value = item.x.goal));
    placed = true;
    wake();
  });
  resize.observe(pane);

  // abre as portas quando as primeiras camisas já estão penduradas (ou depois de um tempo)
  const started = Date.now();
  const waiting = setInterval(() => {
    const asked = items.filter((i) => i.asked);
    if ((placed && asked.length && !dressing) || Date.now() - started > 4000) {
      clearInterval(waiting);
      onReady();
    }
  }, 80);

  return {
    hover,
    select,
    dispose() {
      disposed = true;
      clearInterval(waiting);
      clearTimeout(resting);
      cancelAnimationFrame(frame);
      resize.disconnect();
      cancelAnimationFrame(uploading);
      panelMaker.dispose();
      disposeTree(scene);
      environment.dispose();
      pmrem.dispose();
      renderer.dispose();
      canvas.remove();
    },
  };
}
