import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import styled from 'styled-components';
import { createStadium, farOf, type Stadium } from '@/three/stadium';
import { disposeTree } from '@/three/cloth';
import type { ArenaSpec, StadiumModel } from '@/utils/stadiums';

const Pane = styled.div`
  position: absolute;
  inset: 0;

  canvas {
    display: block;
    width: 100%;
    height: 100%;
    cursor: grab;
  }
  canvas:active {
    cursor: grabbing;
  }
`;
export interface StadiumHandle {
  zoom: (by: number) => void;
}
interface Props {
  model: StadiumModel | ArenaSpec;
  year: number;
  night: boolean;
  handle: React.MutableRefObject<StadiumHandle | null>;
  onReady: () => void;
  onFail: () => void;
}
interface Stage {
  show: (model: StadiumModel | ArenaSpec, year: number) => void;
  night: (on: boolean) => void;
}

/** A maquete do estádio: gira devagar, vira com o dedo ou o mouse, e troca de época sem mudar o ângulo. */
export default function Stadium3D({ model, year, night, handle, onReady, onFail }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const stage = useRef<Stage | null>(null);
  const told = useRef({ onReady, onFail });

  useEffect(() => {
    const pane = ref.current!;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    } catch {
      told.current.onFail();
      return;
    }
    renderer.toneMapping = THREE.NeutralToneMapping;
    renderer.setPixelRatio(Math.min(2, devicePixelRatio));
    renderer.shadowMap.enabled = true;
    // nada se mexe na maquete: a sombra é feita uma vez por época
    renderer.shadowMap.autoUpdate = false;
    const canvas = renderer.domElement;
    const scene = new THREE.Scene();
    // a sombra cobre a maquete inteira, também a dos estádios grandes
    const reach = Math.max(125, farOf(model) * 0.42);
    const sun = new THREE.DirectionalLight(0xfff1dc, 3.5);
    sun.position.set(-90, 130, 70);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 20, far: 340 });
    sun.shadow.bias = -0.0016;
    const sky = new THREE.HemisphereLight(0xdcebf7, 0x8c8371, 2.3);
    scene.add(sun, sky);
    const camera = new THREE.PerspectiveCamera(28, 1, 5, 900);
    camera.position.set(-0.5, 0.62, 0.82).setLength(farOf(model));
    pane.append(canvas);

    const controls = new OrbitControls(camera, canvas);
    // na vertical o dedo continua rolando a página
    canvas.style.touchAction = 'pan-y';
    controls.enablePan = false;
    controls.enableDamping = true;
    controls.minDistance = 70;
    controls.minPolarAngle = 0.12;
    controls.maxPolarAngle = 1.5;
    controls.rotateSpeed = 0.6;
    controls.autoRotate = !matchMedia('(prefers-reduced-motion: reduce)').matches;
    controls.autoRotateSpeed = 0.5;
    controls.enableZoom = false;
    // a roda do mouse só aproxima depois que a pessoa pega a maquete; antes disso, rola a página
    const grab = () => {
      controls.enableZoom = true;
      controls.autoRotate = false;
    };
    const leave = () => (controls.enableZoom = false);
    canvas.addEventListener('pointerdown', grab, { capture: true });
    canvas.addEventListener('mouseleave', leave);

    let built: Stadium | null = null, dark = false, frame = 0, seen = true;
    const drop = () => {
      if (!built) return;
      scene.remove(built.group);
      disposeTree(built.group);
      built.group.traverse((o) => (o instanceof THREE.InstancedMesh || o instanceof THREE.SpotLight) && o.dispose());
    };
    stage.current = {
      show(next, when) {
        drop();
        built = createStadium(next, when);
        built.night(dark);
        scene.add(built.group);
        renderer.shadowMap.needsUpdate = true;
      },
      night(on) {
        dark = on;
        sun.color.set(on ? 0x9db7e8 : 0xfff1dc);
        sun.intensity = on ? 0.22 : 3.5;
        sky.intensity = on ? 0.28 : 2.3;
        built?.night(on);
      },
    };
    handle.current = {
      zoom(by) {
        controls.autoRotate = false;
        camera.position.setLength(THREE.MathUtils.clamp(camera.position.length() * by, controls.minDistance, controls.maxDistance));
      },
    };
    const tick = () => {
      frame = requestAnimationFrame(tick);
      if (!seen) return;
      controls.update();
      renderer.render(scene, camera);
    };
    const size = new ResizeObserver(() => {
      renderer.setSize(pane.clientWidth, pane.clientHeight, false);
      camera.aspect = pane.clientWidth / Math.max(1, pane.clientHeight);
      // em tela estreita a maquete precisa ficar mais longe para caber
      const far = farOf(model) * Math.max(1, 1.55 / camera.aspect);
      controls.maxDistance = far * 1.15;
      camera.position.setLength(far);
      camera.updateProjectionMatrix();
    });
    size.observe(pane);
    const watch = new IntersectionObserver(([entry]) => (seen = entry.isIntersecting));
    watch.observe(pane);
    frame = requestAnimationFrame(() => {
      tick();
      told.current.onReady();
    });
    return () => {
      cancelAnimationFrame(frame);
      size.disconnect();
      watch.disconnect();
      controls.dispose();
      drop();
      sun.dispose();
      stage.current = null;
      handle.current = null;
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
    };
  }, [model, handle]);

  useEffect(() => stage.current?.show(model, year), [model, year]);
  useEffect(() => stage.current?.night(night), [night]);
  return <Pane ref={ref} />;
}
