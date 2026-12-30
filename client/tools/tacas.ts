// Gera as fotos das taças que a página do time usa (public/tacas). Abrir em http://localhost:5173/tools/tacas.html (ou ?so=nordeste,recopa)
import * as THREE from 'three';
import { createCup, createCupKit, cupStudio } from '@/three/cup';
import { CUP_MODELS, cupReach, type CupModel, type Win } from '@/utils/cups';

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
  const reach = cupReach(model);
  camera.position.set(0, 0.72, 3.45 * reach);
  camera.lookAt(0, reach > 1.3 ? 0.45 : 0.5, 0);
  renderer.render(scene, camera);
  const url = renderer.domElement.toDataURL('image/webp', 0.9);
  renderer.dispose();
  renderer.forceContextLoss();
  return url;
}
Object.assign(window, { shoot, models: CUP_MODELS });
const only = new URLSearchParams(location.search).get('so')?.split(',');
for (const model of CUP_MODELS.filter((m) => !only || only.includes(m))) {
  const link = document.createElement('a');
  link.download = `${model}.webp`;
  link.href = shoot(model);
  link.innerHTML = `<img src="${link.href}" alt="${model}" style="background:#22180f">`;
  document.body.append(link);
}
document.title = 'pronto';
