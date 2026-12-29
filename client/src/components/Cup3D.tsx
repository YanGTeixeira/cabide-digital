import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import styled from 'styled-components';
import { createCup, createCupKit, cupStudio } from '@/three/cup';
import { disposeTree } from '@/three/cloth';
import { cupModel, type Win } from '@/utils/cups';

const Pane = styled.div`
  position: absolute;
  inset: 0;

  canvas {
    display: block;
    width: 100%;
    height: 100%;
    cursor: grab;
    touch-action: pan-y;
  }
  canvas:active {
    cursor: grabbing;
  }
`;

/** A taça girando devagar; arrastar vira para o lado que a pessoa quiser. */
export default function Cup3D({ win, onReady }: { win: Win; onReady: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const ready = useRef(onReady);
  const { name, level, year } = win;
  useEffect(() => {
    const pane = ref.current!;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    } catch {
      return; // sem WebGL fica a foto
    }
    renderer.toneMapping = THREE.NeutralToneMapping;
    renderer.setPixelRatio(Math.min(2, devicePixelRatio));
    const canvas = renderer.domElement;
    const studio = cupStudio(renderer);
    const scene = new THREE.Scene();
    const cup = createCup({ name, level, year }, createCupKit(studio.texture), 1);
    const key = new THREE.DirectionalLight(0xfff4e4, 1.6);
    key.position.set(-2, 3, 4);
    scene.add(cup, key, new THREE.HemisphereLight(0xffffff, 0x6b5442, 0.7));
    const wide = cupModel({ name, level, year }) === 'catarinense-2012';
    const camera = new THREE.PerspectiveCamera(18, 1, 0.1, 20);
    camera.position.set(0, 0.72, wide ? 4.9 : 3.6);
    camera.lookAt(0, wide ? 0.42 : 0.5, 0);
    pane.append(canvas);

    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    let angle = -0.35, speed = still ? 0 : 0.35, held: number | null = null, before = 0, frame = 0;
    const draw = () => {
      cup.rotation.y = angle;
      renderer.render(scene, camera);
    };
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - before) / 1000);
      before = now;
      if (held === null) {
        speed += ((still ? 0 : 0.35) - speed) * Math.min(1, dt * 1.5);
        angle += speed * dt;
      }
      draw();
      frame = requestAnimationFrame(tick);
    };
    const size = new ResizeObserver(() => {
      renderer.setSize(pane.clientWidth, pane.clientHeight, false);
      camera.aspect = pane.clientWidth / Math.max(1, pane.clientHeight);
      camera.updateProjectionMatrix();
      draw();
    });
    size.observe(pane);
    const down = (e: PointerEvent) => {
      held = e.clientX;
      speed = 0;
      canvas.setPointerCapture(e.pointerId);
    };
    const move = (e: PointerEvent) => {
      if (held === null) return;
      const by = (e.clientX - held) * 0.012;
      held = e.clientX;
      angle += by;
      speed = Math.max(-6, Math.min(6, by * 40));
    };
    const up = () => (held = null);
    canvas.addEventListener('pointerdown', down);
    canvas.addEventListener('pointermove', move);
    canvas.addEventListener('pointerup', up);
    canvas.addEventListener('pointercancel', up);
    frame = requestAnimationFrame((now) => {
      before = now;
      tick(now);
      ready.current();
    });
    return () => {
      cancelAnimationFrame(frame);
      size.disconnect();
      disposeTree(scene);
      studio.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
    };
  }, [name, level, year]);
  return <Pane ref={ref} />;
}
