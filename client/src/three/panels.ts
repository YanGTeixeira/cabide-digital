import * as THREE from 'three';
import type { ShirtShape } from './buildShirt';
import type { PanelData } from './panels.worker';

export type Panels = [THREE.BufferGeometry, THREE.BufferGeometry];

/** Pede frente e costas de uma camisa a uma tarefa em segundo plano. */
export function createPanelMaker() {
  const worker = new Worker(new URL('./panels.worker.ts', import.meta.url), { type: 'module' });
  const waiting = new Map<number, { resolve: (panels: Panels) => void; reject: (error: Error) => void }>();
  let next = 0;
  worker.onmessage = ({ data }: MessageEvent<{ id: number; panels: PanelData[] }>) => {
    waiting.get(data.id)?.resolve(data.panels.map(toGeometry) as Panels);
    waiting.delete(data.id);
  };
  worker.onerror = () => {
    waiting.forEach(({ reject }) => reject(new Error('Falha ao montar a camisa.')));
    waiting.clear();
  };
  return {
    make: (shape: ShirtShape, light: boolean) =>
      new Promise<Panels>((resolve, reject) => {
        waiting.set(next, { resolve, reject });
        worker.postMessage({ id: next++, shape, light });
      }),
    dispose: () => worker.terminate(),
  };
}

function toGeometry({ position, normal, uv, index }: PanelData) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(position, 3));
  geometry.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
  geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geometry.setIndex(new THREE.BufferAttribute(index, 1));
  return geometry;
}
