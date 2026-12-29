import * as THREE from 'three';
import type { ShirtSummary } from '@/types';
import { mediaUrl } from '@/utils/api';
import { hangerGeometry, type ShirtShape } from './buildShirt';
import { closetMaterial, createCover, type Twist } from './cloth';
import { GENERIC_SHAPE } from './genericShape';
import { createPanelMaker, type Panels } from './panels';

export type Cloth = THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;

/** Carrega e libera as camisas de uma cena com muitas delas (guarda-roupa e salas). */
export function createDresser(renderer: THREE.WebGLRenderer) {
  const loader = new THREE.ImageBitmapLoader().setOptions({ imageOrientation: 'flipY', premultiplyAlpha: 'none' });
  const panelMaker = createPanelMaker();
  const steel = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35, metalness: 0.2 });
  const shapes = new Map<string, ShirtShape>();
  let disposed = false;

  // o volume calculado fica guardado: é leve, e a camisa pode sair e voltar pra cena
  const panels = new Map<string, Promise<Panels>>();
  const panelsOf = (id: string, shape: ShirtShape, light: boolean) => {
    const key = `${id}${light}`;
    if (!panels.has(key)) panels.set(key, panelMaker.make(shape, light));
    return panels.get(key)!;
  };

  const base = (id: string) => mediaUrl(`/uploads/3d/${id}`);
  /** Decodifica fora da página e manda pra placa de vídeo uma textura por quadro. */
  const uploads: (() => void)[] = [];
  let uploading = 0;
  function uploadNext() {
    uploads.shift()?.();
    uploading = uploads.length ? requestAnimationFrame(uploadNext) : 0;
  }
  async function loadTexture(id: string, name: string, shape: ShirtShape) {
    const texture = new THREE.Texture(await loader.loadAsync(`${base(id)}/${name}.webp?v=${shape.version}`));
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
  }

  return {
    shapes,
    loadTexture,
    panelsOf,
    /** Veste a camisa no cabide. Sem modelo próprio, usa o molde comum na cor da foto. `sharp` já traz o tecido completo. */
    async dress(body: THREE.Group, shirt: ShirtSummary, twist: Twist, sharp = false) {
      const { id } = shirt;
      let shape = shapes.get(id) ?? GENERIC_SHAPE;
      let textures: THREE.Texture[] = [];
      if (shirt.model3d)
        try {
          if (!shapes.has(id)) {
            const res = await fetch(`${base(id)}/shape.json`, { cache: 'no-cache' });
            if (!res.ok) throw new Error(String(res.status));
            shape = (await res.json()) as ShirtShape;
          }
          textures = await Promise.all((sharp ? ['front', 'back', 'inner'] : ['front_s', 'back_s']).map((name) => loadTexture(id, name, shape)));
          shapes.set(id, shape);
        } catch {
          // arquivo faltando ou sem rede: fica com o molde comum
          shape = GENERIC_SHAPE;
        }
      const geometry = disposed ? null : await panelsOf(shapes.has(id) ? id : 'comum', shape, !sharp).catch(() => null);
      if (disposed || !geometry) {
        textures.forEach((texture) => texture.dispose());
        return null;
      }
      const color = new THREE.Color(shirt.color ?? '#8c9aa5');
      geometry.forEach((panel, i) => {
        const cover = sharp ? createCover() : undefined; // de perto, a assinatura pode ser refeita
        const material = closetMaterial(textures[i] ?? null, textures[2] ?? textures[1] ?? null, twist, cover);
        material.userData.cover = cover;
        if (textures[2]) material.userData.fade.value = 0; // o avesso já vem pronto
        if (!textures.length) material.color.copy(color);
        const mesh = new THREE.Mesh(panel, material);
        mesh.name = i ? 'back' : 'front';
        mesh.castShadow = mesh.receiveShadow = true;
        body.add(mesh);
      });
      body.add(new THREE.Mesh(hangerGeometry(shape.curves.shoulder.at(-1)!), steel));
      return shape;
    },
    /** Longe da vista, devolve a memória da placa de vídeo. */
    undress(body: THREE.Group) {
      for (const mesh of body.children as Cloth[]) {
        mesh.geometry.dispose(); // o cálculo fica; só sai da placa
        if (mesh.material === (steel as THREE.Material)) continue;
        mesh.material.map?.dispose();
        mesh.userData.light?.dispose();
        if (mesh.userData.light) mesh.material.userData.inner.value?.dispose();
        mesh.material.dispose();
      }
      body.clear();
    },
    dispose() {
      disposed = true;
      cancelAnimationFrame(uploading);
      panelMaker.dispose();
      steel.dispose();
    },
  };
}

/**
 * Se os quadros demoram, desenha menor durante o movimento e volta à nitidez
 * cheia depois de um instante parada. São só dois tamanhos: trocar custa caro.
 */
export function adaptiveResolution(renderer: THREE.WebGLRenderer, redraw: () => void) {
  const sharpest = Math.min(devicePixelRatio, 2);
  const lighter = Math.max(0.6, sharpest * 0.6);
  renderer.setPixelRatio(sharpest);
  let slow = 0;
  let struggling = false;
  let timer = 0;
  const stop = () => clearTimeout(timer);
  return {
    stop,
    /** Vai começar a se mexer. */
    start() {
      stop();
      if (struggling) renderer.setPixelRatio(lighter);
    },
    /** Quanto levou o último quadro. */
    pace(ms: number) {
      slow += (Math.min(ms, 50) - slow) * 0.12; // média móvel: um engasgo só não conta
      if (struggling || slow < 26) return;
      struggling = true;
      renderer.setPixelRatio(lighter);
    },
    /** Parou de se mexer. */
    rest() {
      stop();
      timer = window.setTimeout(() => {
        if (renderer.getPixelRatio() === sharpest) return;
        renderer.setPixelRatio(sharpest);
        redraw();
      }, 500);
    },
  };
}

export interface Spring {
  value: number;
  speed: number;
  goal: number;
}
export const spring = (value: number): Spring => ({ value, speed: 0, goal: value });
/** Avança a mola e devolve o quanto ela ainda está se mexendo. */
export function step(s: Spring, stiffness: number, damping: number, dt: number) {
  s.speed += ((s.goal - s.value) * stiffness - s.speed * damping) * dt;
  s.value += s.speed * dt;
  return Math.abs(s.speed) + Math.abs(s.goal - s.value);
}
