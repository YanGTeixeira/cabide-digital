import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Shirt, Wall } from '@/types';
import { FRAME, POSTER, SKIRTING } from '@/utils/poster';
import { WALLS } from '@/utils/rooms';
import { disposeTree } from './cloth';
import { createDresser } from './dresser';
import { poolTexture, washTexture } from './museumTextures';
import { woodTexture } from './wardrobe';

const FW = 4.3; // largura da moldura, a mesma das salas
const UNIT = FW / FRAME.width; // quanto vale um pixel, na parede
const DISTANCE = 15;
const FLOOR = (POSTER.height / 2 - SKIRTING) * UNIT; // altura do piso, com o meio da imagem em zero
const FH = FRAME.height * UNIT;
const CENTER = (POSTER.height / 2 - FRAME.top - FRAME.height / 2) * UNIT;
const box = (w: number, h: number, d: number, x = 0, y = 0, z = 0) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);

/** Um pedaço de parede do museu com a camisa em 3D, do tamanho exato da imagem. */
export async function createScene(shirt: Shirt) {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(1);
  renderer.setSize(POSTER.width, POSTER.height, false);
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.shadowMap.enabled = true;

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  const environment = pmrem.fromScene(new RoomEnvironment(), 0.04);
  scene.environment = environment.texture;
  scene.environmentIntensity = 0.5;
  scene.add(new THREE.HemisphereLight(0xfff4e4, 0x6b5442, 1.5));
  const tall = POSTER.height * UNIT;
  const camera = new THREE.PerspectiveCamera(THREE.MathUtils.radToDeg(2 * Math.atan(tall / 2 / DISTANCE)), POSTER.width / POSTER.height, 1, 40);
  camera.position.z = DISTANCE;

  const lamp = new THREE.SpotLight(0xfff1de, 170, 0, 0.62, 0.9, 2);
  lamp.position.set(0.7, CENTER + 5.4, 5.6);
  lamp.target.position.set(0, CENTER - 0.2, 0);
  lamp.castShadow = true;
  lamp.shadow.mapSize.set(2048, 2048);
  lamp.shadow.camera.near = 2;
  lamp.shadow.camera.far = 14;
  lamp.shadow.normalBias = 0.03;
  lamp.shadow.radius = 6;
  scene.add(lamp, lamp.target);

  const paint = new THREE.MeshStandardMaterial({ map: washTexture(), roughness: 0.94 });
  const panel = new THREE.MeshStandardMaterial({ roughness: 0.95 });
  const trim = new THREE.MeshStandardMaterial({ roughness: 0.6 });
  const brass = new THREE.MeshStandardMaterial({ color: 0xc9ad7f, roughness: 0.5, metalness: 0.15 });
  const wood = woodTexture();
  wood.wrapT = THREE.RepeatWrapping;
  wood.repeat.set(1.5, 1);
  wood.anisotropy = 8;
  const glow = new THREE.MeshBasicMaterial({ map: poolTexture(), color: 0xffe9cc, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false });
  const parts: [THREE.BufferGeometry, THREE.Material][] = [
    [new THREE.PlaneGeometry(12, 13).translate(0, 6.5 + FLOOR, 0), paint],
    [box(12, 0.42, 0.1, 0, 0.21 + FLOOR, 0.05), trim],
    [new THREE.PlaneGeometry(12, 12).rotateX(-Math.PI / 2).translate(0, FLOOR, 6), new THREE.MeshStandardMaterial({ map: wood, color: 0xffe2c0, roughness: 0.34, envMapIntensity: 0.7 })],
    [new THREE.PlaneGeometry(FW, FH).translate(0, CENTER, 0.05), panel],
    [
      mergeGeometries([
        ...[-1, 1].map((s) => box(0.07, FH + 0.07, 0.2, (s * FW) / 2, CENTER, 0.1)),
        ...[-1, 1].map((s) => box(FW + 0.07, 0.07, 0.2, 0, CENTER + (s * FH) / 2, 0.1)),
      ]),
      brass,
    ],
    [new THREE.PlaneGeometry(7, 8.4).translate(0, CENTER + 0.5, 0.03), glow],
  ];
  for (const [geometry, material] of parts) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.receiveShadow = material !== glow;
    scene.add(mesh);
  }

  const dresser = createDresser(renderer);
  const body = new THREE.Group();
  scene.add(body);
  const dispose = () => {
    dresser.dispose();
    disposeTree(scene);
    lamp.dispose();
    environment.dispose();
    pmrem.dispose();
    renderer.dispose();
    renderer.forceContextLoss(); // abrir e fechar várias vezes não acumula contextos
  };
  try {
    if (!(await dresser.dress(body, shirt, { value: 0 }, true)) || !dresser.shapes.has(shirt.id)) throw new Error('3d');
  } catch (error) {
    dispose();
    throw error;
  }
  // do gancho à barra, a camisa ocupa a moldura com uma folga
  const size = new THREE.Box3().setFromObject(body);
  const scale = Math.min((FH * 0.9) / (size.max.y - size.min.y), (FW * 0.9) / (size.max.x - size.min.x));
  body.scale.setScalar(scale);
  const hook = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.75, 10).rotateX(Math.PI / 2), brass);
  body.position.set(0, CENTER - ((size.max.y + size.min.y) / 2) * scale, 0.62);
  hook.position.set(0, body.position.y + size.max.y * scale - 0.06, 0.38);
  scene.add(hook);

  return {
    paint(wall: Wall, side: 'front' | 'back'): CanvasImageSource {
      const { color, dark } = WALLS[wall];
      paint.color.set(color);
      trim.color.set(color).multiplyScalar(0.55);
      panel.color.set(color).lerp(new THREE.Color(dark ? 0xffffff : 0x6e675b), dark ? 0.07 : 0.12);
      glow.opacity = dark ? 0.2 : 0.1;
      body.rotation.y = side === 'back' ? Math.PI : 0;
      renderer.render(scene, camera);
      return renderer.domElement;
    },
    dispose,
  };
}
