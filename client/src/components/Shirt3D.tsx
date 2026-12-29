import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import styled from 'styled-components';
import { buildBack, buildFront, buildHanger, buildRail, RAIL_Y, UNIT, type ShirtShape } from '@/three/buildShirt';
import { clothMaterial, disposeTree, weaveTexture } from '@/three/cloth';
import { useT } from '@/contexts/LocaleContext';
import { FilterButton } from '@/components/ui';

const MAX_ZOOM = 6;

const Pane = styled.div`
  position: relative;
  height: 100%;
  background: radial-gradient(circle at 50% 42%, var(--surface), var(--surface-2) 75%);

  canvas {
    display: block;
    cursor: grab;
    /* deixa a página rolar na vertical com o dedo */
    touch-action: pan-y;
  }
  canvas:active {
    cursor: grabbing;
  }
  > div {
    position: absolute;
    inset: auto 0 12px;
    display: flex;
    justify-content: center;
    gap: 4px;
    pointer-events: none;
  }
  > p {
    position: absolute;
    inset: auto 0 58px;
    width: fit-content;
    max-width: calc(100% - 24px);
    margin: 0 auto;
    padding: 5px 12px;
    border-radius: var(--radius);
    background: var(--surface);
    color: var(--ink-2);
    font-size: var(--text-sm);
    text-align: center;
    pointer-events: none;
  }
  > div button {
    pointer-events: auto;
  }
  > div button:not([aria-pressed='true']) {
    background: var(--surface);
  }
  > div button:disabled {
    opacity: 0.45;
    cursor: default;
  }
`;

export default function Shirt3D({ base, shape }: { base: string; shape: ShirtShape }) {
  const { t } = useT();
  const paneRef = useRef<HTMLDivElement>(null);
  const turnTo = useRef<(back: boolean) => void>(() => {});
  const zoomBy = useRef<(factor: number) => void>(() => {});
  const [showingBack, setShowingBack] = useState(false);
  const [level, setLevel] = useState(1);

  useEffect(() => {
    const pane = paneRef.current!;
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    pane.prepend(renderer.domElement);

    const scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(renderer);
    const environment = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = environment.texture;
    scene.environmentIntensity = 0.5;
    const key = new THREE.DirectionalLight(0xffffff, 1.55);
    key.position.set(-2.2, 2.4, 5);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    Object.assign(key.shadow.camera, { left: -2, right: 2, top: 2, bottom: -3.4, near: 1, far: 10 });
    key.shadow.bias = -0.0006;
    key.shadow.normalBias = 0.02;
    key.shadow.radius = 5;
    scene.add(key);

    const camera = new THREE.PerspectiveCamera(26, 1, 0.1, 40);
    const twist = { value: 0 };
    const weave = weaveTexture();
    const loader = new THREE.TextureLoader();
    let disposed = false;
    const load = (name: string) => {
      const texture = loader.load(`${base}/${name}.webp?v=${shape.version}`, () => !disposed && wake());
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.anisotropy = renderer.capabilities.getMaxAnisotropy();
      return texture;
    };
    const cloth = (name: string, side: THREE.Side) => clothMaterial(load(name), side, weave, twist);

    const front = buildFront(shape);
    const back = buildBack(shape);
    const shirt = new THREE.Group();
    // cada painel tem direito e avesso; o avesso das costas é o que aparece pela gola
    for (const [geometry, outer, inner] of [[front, 'front', 'lining'], [back, 'back', 'inner']] as const) {
      const outside = new THREE.Mesh(geometry, cloth(outer, THREE.FrontSide));
      const lining = new THREE.Mesh(geometry, cloth(inner, THREE.BackSide));
      outside.castShadow = outside.receiveShadow = lining.receiveShadow = true;
      shirt.add(outside, lining);
    }
    shirt.add(buildHanger(shape));
    // gira em torno do gancho, que fica preso no trilho
    const pivot = new THREE.Group();
    pivot.position.y = RAIL_Y;
    shirt.position.y = -RAIL_Y;
    pivot.add(shirt);
    scene.add(pivot, buildRail());

    let yaw = still ? 0.35 : -1.1;
    let target = 0.35;
    let speed = 0;
    let twistSpeed = 0;
    let tilt = 0;
    let zoom = 1;
    let zoomTarget = 1;
    // deslocamento da vista quando aproximada, em unidades da cena
    const pan = new THREE.Vector2();
    const panTarget = new THREE.Vector2();
    const view = { width: 1, height: 1 }; // o que cabe na tela sem zoom
    const fingers = new Map<number, { x: number; y: number }>();
    let drag = false;
    let frame = 0;
    let previous = 0;

    function draw() {
      pivot.rotation.set(tilt, yaw, 0);
      const height = 2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
      // sobra embaixo para os botões não cobrirem a barra em telas baixas
      const tall = 3.85 * (1 + 26 / Math.max(200, pane.clientHeight));
      const distance = Math.max(tall / height, (shape.frame[0] * 2 * UNIT + 0.13) / (height * camera.aspect));
      view.height = distance * height;
      view.width = view.height * camera.aspect;
      // fecha a lente em vez de chegar perto: não distorce nem atravessa o tecido
      camera.zoom = zoom;
      camera.updateProjectionMatrix();
      camera.position.set(pan.x, -1.32 - (tall - 3.85) / 2 + pan.y, distance);
      camera.lookAt(pan.x, camera.position.y, 0);
      renderer.render(scene, camera);
    }
    function tick(now: number) {
      const dt = Math.min(0.032, (now - previous) / 1000 || 0.016);
      previous = now;
      const before = speed;
      if (!drag) {
        speed += ((target - yaw) * 14 - speed * 4.2) * dt;
        tilt += -tilt * 6 * dt;
      }
      yaw += drag ? 0 : speed * dt;
      const push = THREE.MathUtils.clamp((speed - before) / dt, -40, 40);
      twistSpeed += (-twist.value * 60 - twistSpeed * 5 - push * 0.45) * dt;
      twist.value = THREE.MathUtils.clamp(twist.value + twistSpeed * dt, -0.7, 0.7);
      const ease = Math.min(1, dt * 12);
      zoom += (zoomTarget - zoom) * ease;
      pan.lerp(panTarget, ease);
      if (drag) speed *= 0.9;
      draw();
      const moving = drag || Math.abs(speed) + Math.abs(target - yaw) + Math.abs(twistSpeed) + Math.abs(twist.value) + Math.abs(zoomTarget - zoom) + pan.distanceTo(panTarget) + Math.abs(tilt) > 0.004;
      frame = moving ? requestAnimationFrame(tick) : 0; // parada, não gasta bateria
    }
    function wake() {
      if (still && !drag) {
        yaw = target;
        zoom = zoomTarget;
        pan.copy(panTarget);
        tilt = 0;
        draw();
      } else if (!frame) {
        previous = performance.now();
        frame = requestAnimationFrame(tick);
      }
    }
    const isBack = (angle: number) => Math.cos(angle) < 0;
    turnTo.current = (toBack) => {
      const turn = Math.round((yaw - (toBack ? Math.PI : 0)) / (2 * Math.PI)) * 2 * Math.PI;
      target = turn + (toBack ? Math.PI : 0) + 0.35;
      setShowingBack(toBack);
      wake();
    };

    const canvas = renderer.domElement;
    /** Move a vista em pixels, sem deixar a camisa sair do quadro. */
    const panBy = (dx: number, dy: number) => {
      const unit = view.height / pane.clientHeight / zoomTarget;
      const roomX = (view.width / 2) * (1 - 1 / zoomTarget);
      const roomY = (view.height / 2) * (1 - 1 / zoomTarget);
      panTarget.x = THREE.MathUtils.clamp(panTarget.x - dx * unit, -roomX, roomX);
      panTarget.y = THREE.MathUtils.clamp(panTarget.y + dy * unit, -roomY, roomY);
    };
    /** Aproxima mantendo parado o ponto sob o cursor (ou o centro). */
    const zoomTo = (value: number, clientX?: number, clientY?: number) => {
      const next = THREE.MathUtils.clamp(value, 1, MAX_ZOOM);
      const box = canvas.getBoundingClientRect();
      const x = clientX === undefined ? 0 : clientX - box.left - box.width / 2;
      const y = clientY === undefined ? 0 : clientY - box.top - box.height / 2;
      const ratio = next / zoomTarget;
      zoomTarget = next < 1.02 ? 1 : next;
      panBy(x * (1 - ratio), y * (1 - ratio));
      // aproximada, o dedo passeia pela camisa; sem zoom, a página rola
      canvas.style.touchAction = zoomTarget > 1 ? 'none' : 'pan-y';
      setLevel(zoomTarget);
      wake();
    };
    zoomBy.current = (factor) => zoomTo(zoomTarget * factor);

    const release = () => {
      if (!drag) return;
      drag = false;
      target = still ? yaw : yaw + speed * 0.14; // segue um pouco no embalo e fica onde a pessoa deixou
      setShowingBack(isBack(target));
    };
    const onDown = (e: PointerEvent) => {
      fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      canvas.setPointerCapture(e.pointerId);
      if (fingers.size > 1) release();
      else if (zoomTarget === 1) drag = true;
      wake();
    };
    const onMove = (e: PointerEvent) => {
      const last = fingers.get(e.pointerId);
      if (!last) return;
      const now = { x: e.clientX, y: e.clientY };
      fingers.set(e.pointerId, now);
      const other = [...fingers].find(([id]) => id !== e.pointerId)?.[1];
      if (other) {
        const spread = (p: { x: number; y: number }) => Math.max(20, Math.hypot(p.x - other.x, p.y - other.y));
        panBy((now.x - last.x) / 2, (now.y - last.y) / 2);
        zoomTo((zoomTarget * spread(now)) / spread(last), (now.x + other.x) / 2, (now.y + other.y) / 2);
      } else if (drag) {
        const delta = (now.x - last.x) * 0.0095;
        yaw += delta;
        speed = speed * 0.5 + delta * 30;
        twistSpeed -= delta * 7;
        tilt = THREE.MathUtils.clamp(tilt + (now.y - last.y) * 0.002, -0.22, 0.22);
      } else if (zoomTarget > 1) {
        panBy(now.x - last.x, now.y - last.y);
        wake();
      }
    };
    const onUp = (e: PointerEvent) => {
      if (!fingers.delete(e.pointerId)) return;
      release();
      wake();
    };
    const onDouble = (e: MouseEvent) => zoomTo(zoomTarget > 1 ? 1 : 2.5, e.clientX, e.clientY);
    const onWheel = (e: WheelEvent) => {
      if (zoomTarget === 1 && e.deltaY > 0) return; // já está inteira: a página rola
      e.preventDefault();
      const pixels = THREE.MathUtils.clamp(e.deltaMode === 1 ? e.deltaY * 33 : e.deltaY, -120, 120);
      zoomTo(zoomTarget * Math.exp(-pixels * (e.ctrlKey ? 0.01 : 0.0022)), e.clientX, e.clientY);
    };
    // dois dedos são nossos (pinça), não da rolagem da página
    const onTouch = (e: TouchEvent) => {
      if (e.touches.length > 1 && e.cancelable) e.preventDefault();
    };
    canvas.addEventListener('pointerdown', onDown);
    canvas.addEventListener('pointermove', onMove);
    canvas.addEventListener('pointerup', onUp);
    canvas.addEventListener('pointercancel', onUp);
    canvas.addEventListener('dblclick', onDouble);
    canvas.addEventListener('wheel', onWheel, { passive: false });
    canvas.addEventListener('touchstart', onTouch, { passive: false });
    canvas.addEventListener('touchmove', onTouch, { passive: false });

    const resize = new ResizeObserver(() => {
      camera.aspect = pane.clientWidth / pane.clientHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(pane.clientWidth, pane.clientHeight);
      wake();
    });
    resize.observe(pane);

    return () => {
      disposed = true;
      cancelAnimationFrame(frame);
      resize.disconnect();
      disposeTree(scene);
      weave.dispose();
      environment.dispose();
      pmrem.dispose();
      renderer.dispose();
      canvas.remove();
    };
  }, [base, shape]);

  return (
    <Pane ref={paneRef}>
      {showingBack && shape.backPhoto === false && <p>{t('viewer.noBack')}</p>}
      <div>
        <FilterButton aria-pressed={!showingBack} onClick={() => turnTo.current(false)}>
          {t('shirtForm.front')}
        </FilterButton>
        <FilterButton aria-pressed={showingBack} onClick={() => turnTo.current(true)}>
          {t('shirtForm.back')}
        </FilterButton>
        <FilterButton aria-label={t('viewer.zoomOut')} title={t('viewer.zoomOut')} disabled={level <= 1} onClick={() => zoomBy.current(1 / 1.6)}>
          −
        </FilterButton>
        <FilterButton aria-label={t('viewer.zoomIn')} title={t('viewer.zoomIn')} disabled={level >= MAX_ZOOM} onClick={() => zoomBy.current(1.6)}>
          +
        </FilterButton>
      </div>
    </Pane>
  );
}
