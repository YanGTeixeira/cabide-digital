// Fotografa as maquetes para conferir. Abrir em http://localhost:5173/tools/estadios.html e chamar shoot(modelo) no console.
import * as THREE from 'three';
import { createStadium, farOf } from '@/three/stadium';
import arenas from '@/utils/arenas.json';
import type { ArenaSpec, StadiumModel } from '@/utils/stadiums';

export function shoot(model: StadiumModel | ArenaSpec, night = false, w = 720, h = 480, from = [-0.5, 0.62, 0.82]) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.setSize(w, h);
  const scene = new THREE.Scene();
  const far = farOf(model), reach = Math.max(125, far * 0.42);
  const sun = new THREE.DirectionalLight(night ? 0x9db7e8 : 0xfff1dc, night ? 0.22 : 3.5);
  sun.position.set(-90, 130, 70);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 20, far: 340 });
  sun.shadow.bias = -0.0016;
  const built = createStadium(model, 2026);
  built.night(night);
  scene.add(sun, new THREE.HemisphereLight(0xdcebf7, 0x8c8371, night ? 0.28 : 2.3), built.group);
  const camera = new THREE.PerspectiveCamera(28, w / h, 5, 900);
  camera.position.set(from[0], from[1], from[2]).setLength(far);
  camera.lookAt(0, 0, 0);
  renderer.render(scene, camera);
  const url = renderer.domElement.toDataURL('image/jpeg', 0.85), triangles = renderer.info.render.triangles;
  renderer.dispose();
  renderer.forceContextLoss();
  return { url, triangles };
}
Object.assign(window, { shoot, arenas });
document.title = 'pronto';
