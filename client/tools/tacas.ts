// Gera as fotos das taças que a página do time usa (public/tacas). Abrir em http://localhost:5173/tools/tacas.html
import * as THREE from 'three';
import { createCup, createCupKit, cupStudio } from '@/three/cup';
import { CUP_MODELS, type CupModel, type Win } from '@/utils/cups';

const REAL: Record<string, Win> = {
  'serie-c-1998': { name: 'Campeonato Brasileiro, Série C', level: 'national', year: 1998 },
  'catarinense-1975': { name: 'Campeonato Catarinense', level: 'state', year: 1975 },
  'catarinense-1997': { name: 'Campeonato Catarinense', level: 'state', year: 1997 },
  'catarinense-2012': { name: 'Campeonato Catarinense', level: 'state', year: 2012 },
  'catarinense-2019': { name: 'Campeonato Catarinense', level: 'state', year: 2019 },
  'catarinense-2021': { name: 'Campeonato Catarinense', level: 'state', year: 2021 },
  'catarinense-2025': { name: 'Campeonato Catarinense', level: 'state', year: 2025 },
  'sul-sudeste-2026': { name: 'Copa Sul-Sudeste', level: 'regional', year: 2026 },
};
export function shoot(model: CupModel, turn = -0.35, w = 384, h = 480) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.setSize(w, h);
  const studio = cupStudio(renderer);
  const scene = new THREE.Scene();
  const cup = createCup(REAL[model] ?? { name: ' ', level: model as Win['level'], year: null }, createCupKit(studio.texture), 1);
  cup.rotation.y = turn;
  const key = new THREE.DirectionalLight(0xfff4e4, 1.6);
  key.position.set(-2, 3, 4);
  scene.add(cup, key, new THREE.HemisphereLight(0xffffff, 0x6b5442, 0.7));
  const camera = new THREE.PerspectiveCamera(18, w / h, 0.1, 20);
  const wide = model === 'catarinense-2012';
  camera.position.set(0, 0.72, wide ? 4.9 : 3.45);
  camera.lookAt(0, wide ? 0.45 : 0.5, 0);
  renderer.render(scene, camera);
  const url = renderer.domElement.toDataURL('image/webp', 0.9);
  renderer.dispose();
  renderer.forceContextLoss();
  return url;
}
Object.assign(window, { shoot, models: CUP_MODELS });
for (const model of CUP_MODELS) {
  const link = document.createElement('a');
  link.download = `${model}.webp`;
  link.href = shoot(model);
  link.innerHTML = `<img src="${link.href}" alt="${model}" style="background:#22180f">`;
  document.body.append(link);
}
document.title = 'pronto';
