import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import styled from 'styled-components';
import { buildBack, buildFront, buildHanger, buildRail, RAIL_Y, UNIT, type ShirtShape } from '@/three/buildShirt';
import { clothMaterial, createCover, disposeTree, weaveTexture } from '@/three/cloth';
import { createSignature, inkFrame } from '@/three/signature';
import type { Ink, Spot } from '@/types';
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
  > .tools {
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
  > .tools button {
    pointer-events: auto;
  }
  > .tools button:not([aria-pressed='true']) {
    background: var(--surface);
  }
  > .tools button:disabled {
    opacity: 0.45;
    cursor: default;
  }
`;

const Mark = styled.button`
  position: absolute;
  top: 0;
  left: 0;
  display: grid;
  place-items: center;
  width: 44px;
  height: 44px;
  margin: -22px 0 0 -22px;
  padding: 0;
  border: 0;
  background: none;

  &::before {
    content: '';
    width: 16px;
    height: 16px;
    border: 3px solid #fff;
    border-radius: 50%;
    background: var(--accent);
    box-shadow: 0 1px 6px rgba(0, 0, 0, 0.55);
    transition: transform 0.15s;
  }
  &:hover::before {
    transform: scale(1.25);
  }
`;
const Pen = styled.svg`
  position: absolute;
  top: 0;
  left: 0;
  display: none;
  filter: drop-shadow(0 6px 5px rgba(0, 0, 0, 0.35));
  pointer-events: none;
`;

export interface Mark3D {
  key: string;
  label: string;
  spot: Spot;
  ink: Ink | null;
}
interface Shirt3DProps {
  base: string;
  shape: ShirtShape;
  marks?: Mark3D[];
  /** Ponto aberto: a camisa gira e aproxima. */
  selected?: string | null;
  onSelect?: (key: string) => void;
  /** Muda pra assinatura ser refeita mais uma vez. */
  replay?: number;
  /** Quando existe, um toque na camisa escolhe um lugar. */
  onPick?: (spot: Spot) => void;
}
interface Scene3D {
  place: (marks: Mark3D[]) => void;
  /** `asked`: a pessoa pediu pra ver a assinatura, então ela anda mesmo com movimento reduzido. */
  focus: (mark: Mark3D | null, asked: boolean) => void;
}

const NO_MARKS: Mark3D[] = [];

export default function Shirt3D({ base, shape, marks = NO_MARKS, selected = null, onSelect, replay = 0, onPick }: Shirt3DProps) {
  const { t } = useT();
  const paneRef = useRef<HTMLDivElement>(null);
  const turnTo = useRef<(back: boolean) => void>(() => {});
  const zoomBy = useRef<(factor: number) => void>(() => {});
  const markRefs = useRef(new Map<string, HTMLButtonElement>());
  const penRef = useRef<SVGSVGElement>(null);
  const pickRef = useRef(onPick);
  pickRef.current = onPick;
  const [stage, setStage] = useState<Scene3D | null>(null);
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
    const loaded: Record<string, Promise<unknown>> = {};
    const load = (name: string) => {
      let done = () => {};
      loaded[name] = new Promise<void>((resolve) => (done = resolve));
      const texture = loader.load(`${base}/${name}.webp?v=${shape.version}`, () => {
        done();
        if (!disposed) wake();
      });
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.anisotropy = renderer.capabilities.getMaxAnisotropy();
      return texture;
    };
    const covers = { front: createCover(), back: createCover() };
    const cloth = (name: string, side: THREE.Side) => clothMaterial(load(name), side, weave, twist, name === 'front' || name === 'back' ? covers[name] : undefined);
    const outsides = {} as Record<Spot['side'], THREE.Mesh<THREE.BufferGeometry, THREE.MeshPhysicalMaterial>>;

    const front = buildFront(shape);
    const back = buildBack(shape);
    const shirt = new THREE.Group();
    // cada painel tem direito e avesso; o avesso das costas é o que aparece pela gola
    for (const [geometry, outer, inner] of [[front, 'front', 'lining'], [back, 'back', 'inner']] as const) {
      const outside = new THREE.Mesh(geometry, cloth(outer, THREE.FrontSide));
      const lining = new THREE.Mesh(geometry, cloth(inner, THREE.BackSide));
      outside.castShadow = outside.receiveShadow = lining.receiveShadow = true;
      outsides[outer] = outside;
      shirt.add(outside, lining);
    }
    shirt.add(buildHanger(shape));
    // gira em torno do gancho, que fica preso no trilho
    const pivot = new THREE.Group();
    pivot.position.y = RAIL_Y;
    shirt.position.y = -RAIL_Y;
    pivot.add(shirt);
    scene.add(pivot, buildRail());

    // onde cada ponto do molde fica no volume, com a camisa de frente
    const ray = new THREE.Raycaster();
    scene.updateMatrixWorld(true);
    const rest = { front: outsides.front.matrixWorld.clone(), back: outsides.back.matrixWorld.clone() };
    const anchorOf = ({ side, x, y }: Spot) => {
      const mesh = outsides[side];
      const now = mesh.matrixWorld;
      const sign = side === 'front' ? 1 : -1;
      mesh.matrixWorld = rest[side];
      ray.set(new THREE.Vector3(x * UNIT, -y * UNIT, sign * 3), new THREE.Vector3(0, 0, -sign));
      const hit = ray.intersectObject(mesh)[0];
      mesh.matrixWorld = now;
      const normal = hit?.normal ?? new THREE.Vector3(0, 0, sign);
      return { position: hit?.point ?? new THREE.Vector3(x * UNIT, -y * UNIT, sign * 0.2), normal: normal.clone() };
    };
    let anchors: { key: string; position: THREE.Vector3; normal: THREE.Vector3 }[] = [];
    let signature: ReturnType<typeof createSignature> | null = null;
    let signing: { start: number; anchor: ReturnType<typeof anchorOf>; spot: Spot } | null = null;
    let request = 0; // o último ponto pedido: respostas atrasadas são ignoradas
    let timer = 0;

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

    /** Mede o que cabe na tela e devolve onde a câmera fica. */
    function measure() {
      const height = 2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
      // sobra embaixo para os botões não cobrirem a barra em telas baixas
      const tall = 3.85 * (1 + 26 / Math.max(200, pane.clientHeight));
      const distance = Math.max(tall / height, (shape.frame[0] * 2 * UNIT + 0.13) / (height * camera.aspect));
      view.height = distance * height;
      view.width = view.height * camera.aspect;
      return { distance, middle: -1.32 - (tall - 3.85) / 2 };
    }
    function draw() {
      pivot.rotation.set(tilt, yaw, 0);
      const { distance, middle } = measure();
      // fecha a lente em vez de chegar perto: não distorce nem atravessa o tecido
      camera.zoom = zoom;
      camera.updateProjectionMatrix();
      camera.position.set(pan.x, middle + pan.y, distance);
      camera.lookAt(pan.x, camera.position.y, 0);
      renderer.render(scene, camera);
      for (const { key, position, normal } of anchors) {
        const element = markRefs.current.get(key);
        if (!element) continue;
        const { x, y, facing } = project(position, normal);
        // do outro lado da camisa, o ponto não aparece nem recebe foco
        element.style.visibility = facing > 0.12 ? 'visible' : 'hidden';
        element.style.transform = `translate(${x}px, ${y}px)`;
      }
    }
    const spun = new THREE.Vector3();
    const turned = new THREE.Vector3();
    /** Leva um ponto do volume até a tela, com a mesma torção do tecido. */
    function project(position: THREE.Vector3, normal: THREE.Vector3) {
      const lag = -twist.value * Math.pow(Math.max(0, -position.y) / 2.8, 1.4);
      const axis = pivot.up;
      spun.copy(position).applyAxisAngle(axis, lag);
      spun.y -= RAIL_Y;
      spun.applyEuler(pivot.rotation);
      spun.y += RAIL_Y;
      turned.copy(normal).applyAxisAngle(axis, lag).applyEuler(pivot.rotation);
      spun.project(camera);
      return { x: ((spun.x + 1) / 2) * pane.clientWidth, y: ((1 - spun.y) / 2) * pane.clientHeight, facing: turned.z };
    }
    /** Avança a assinatura e leva a caneta junto. Devolve se ainda está escrevendo. */
    function sign(now: number) {
      if (!signing || !signature) return false;
      const tip = signature.draw(now - signing.start);
      const pen = penRef.current;
      if (!tip) signing = null;
      if (pen) {
        pen.style.display = tip ? 'block' : 'none';
        if (tip && signing) {
          const { position, normal } = signing.anchor;
          const dx = (tip.x - signing.spot.x) * UNIT;
          const dy = -(tip.y - signing.spot.y) * UNIT;
          // no plano que encosta na camisa ali: de perto, basta
          const slope = -(normal.x * dx + normal.y * dy) / (Math.abs(normal.z) < 0.2 ? 0.2 * Math.sign(normal.z || 1) : normal.z);
          const { x, y } = project(new THREE.Vector3(position.x + dx, position.y + dy, position.z + slope), normal);
          pen.style.transform = `translate(${x}px, ${y - 64}px)`;
        }
      }
      return !!signing;
    }
    function stopSigning() {
      clearTimeout(timer);
      signing = null;
      signature?.dispose();
      signature = null;
      if (penRef.current) penRef.current.style.display = 'none';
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
      const writing = sign(now);
      draw();
      const moving = writing || drag || Math.abs(speed) + Math.abs(target - yaw) + Math.abs(twistSpeed) + Math.abs(twist.value) + Math.abs(zoomTarget - zoom) + pan.distanceTo(panTarget) + Math.abs(tilt) > 0.004;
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
    const place = (list: Mark3D[]) => {
      anchors = list.map((m) => ({ key: m.key, ...anchorOf(m.spot) }));
      wake();
    };
    let focused: Mark3D | null = null;
    /** Enquadra o ponto aberto; repete quando a tela muda de tamanho. */
    const aim = (mark: Mark3D) => {
      const framed = mark.ink ? inkFrame(mark.ink, mark.spot.side) : { spot: mark.spot, size: 60 };
      const anchor = anchorOf(framed.spot);
      // de frente pra quem olha, pelo caminho mais curto
      const facing = -Math.atan2(anchor.normal.x, anchor.normal.z);
      target = facing + Math.round((yaw - facing) / (2 * Math.PI)) * 2 * Math.PI;
      const camY = measure().middle;
      zoomTarget = THREE.MathUtils.clamp((view.width * 0.62) / (framed.size * UNIT), 1.6, 4.5);
      const at = anchor.position.clone().applyAxisAngle(pivot.up, target);
      const [roomX, roomY] = [view.width, view.height].map((v) => (v / 2) * (1 - 1 / zoomTarget));
      // um pouco acima do meio: embaixo fica o cartão com a história
      const centerY = at.y - camY - (view.height / zoomTarget) * 0.18;
      panTarget.set(THREE.MathUtils.clamp(at.x, -roomX, roomX), THREE.MathUtils.clamp(centerY, -roomY, roomY));
      setLevel(zoomTarget);
      return { anchor, spot: framed.spot };
    };
    const focus = (mark: Mark3D | null, asked: boolean) => {
      const mine = ++request;
      focused = mark;
      stopSigning();
      if (!mark) {
        zoomTarget = 1;
        panTarget.set(0, 0);
        canvas.style.touchAction = 'pan-y';
        setLevel(1);
        wake();
        return;
      }
      const { anchor, spot } = aim(mark);
      setShowingBack(mark.spot.side === 'back');
      canvas.style.touchAction = 'none';
      wake();
      const { ink } = mark;
      if (!ink || (still && !asked)) return;
      const { side } = mark.spot;
      void loaded[side].then(() => {
        if (disposed || mine !== request) return;
        signature = createSignature(outsides[side].material.map!.image, shape, ink, covers[side]);
        signature.draw(0);
        signature.attach();
        wake();
        // espera a camisa parar de girar
        timer = window.setTimeout(() => {
          signing = { start: performance.now(), anchor, spot };
          wake();
        }, 1500);
      });
    };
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
    let tap: { x: number; y: number } | null = null;
    /** Escolhe o lugar tocado, se for mesmo o lado de fora da camisa. */
    const pick = (clientX: number, clientY: number) => {
      const area = canvas.getBoundingClientRect();
      ray.setFromCamera(new THREE.Vector2(((clientX - area.left) / area.width) * 2 - 1, 1 - ((clientY - area.top) / area.height) * 2), camera);
      const hit = ray.intersectObjects(shirt.children)[0];
      const side = (['front', 'back'] as const).find((s) => outsides[s] === hit?.object);
      if (!side || !hit.uv) return;
      const round = (v: number) => Math.round(v * 10) / 10;
      const [half, top, height] = shape.frame;
      pickRef.current?.({ side, x: round(hit.uv.x * half * 2 - half), y: round((1 - hit.uv.y) * height - top) });
    };
    const onDown = (e: PointerEvent) => {
      tap = fingers.size ? null : { x: e.clientX, y: e.clientY };
      fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      canvas.setPointerCapture(e.pointerId);
      if (fingers.size > 1) release();
      else if (zoomTarget === 1) drag = true;
      wake();
    };
    const onMove = (e: PointerEvent) => {
      const last = fingers.get(e.pointerId);
      if (!last) return;
      if (tap && Math.hypot(e.clientX - tap.x, e.clientY - tap.y) > 6) tap = null;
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
      if (tap && e.type === 'pointerup' && pickRef.current) pick(e.clientX, e.clientY);
      tap = null;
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
      if (focused) aim(focused);
      wake();
    });
    resize.observe(pane);
    setStage({ place, focus });

    return () => {
      disposed = true;
      stopSigning();
      setStage(null);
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

  useEffect(() => stage?.place(marks), [stage, marks]);
  const open = marks.find((m) => m.key === selected) ?? null;
  // compara pelo conteúdo: uma lista nova com o mesmo ponto não recomeça a animação
  const openId = open && JSON.stringify([open.key, open.spot, open.ink]);
  const opened = useRef(false);
  useEffect(() => {
    if (!stage || (!open && !opened.current)) return;
    opened.current = !!open;
    stage.focus(open, replay > 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stage, openId, replay]);

  return (
    <Pane ref={paneRef} style={onPick && { cursor: 'crosshair' }}>
      {!onPick &&
        marks.map((m) => (
          <Mark
            key={m.key}
            type="button"
            ref={(element) => {
              if (element) markRefs.current.set(m.key, element);
              else markRefs.current.delete(m.key);
            }}
            style={{ visibility: 'hidden', display: m.key === selected ? 'none' : undefined }}
            aria-label={m.label}
            title={m.label}
            onClick={() => onSelect?.(m.key)}
          />
        ))}
      <Pen ref={penRef} width="64" height="64" viewBox="0 0 64 64" aria-hidden>
        <path d="M0 64 5 50 14 59Z" fill="#141a3c" />
        <path d="M5 50 47 8 56 17 14 59Z" fill="#e9edf0" />
        <path d="M34 21 47 8 56 17 43 30Z" fill="#8a1538" />
      </Pen>
      {showingBack && shape.backPhoto === false && <p>{t('viewer.noBack')}</p>}
      <div className="tools">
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
