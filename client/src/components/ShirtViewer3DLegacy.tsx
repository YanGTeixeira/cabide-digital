import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import styled from 'styled-components';
import { SHIRT_POINTS } from '@/utils/shirtHelpers';
import { mediaUrl } from '@/utils/api';
import type { Shirt } from '@/types';
import { useT } from '@/contexts/LocaleContext';

const Pane = styled.div`
  height: 100%;
  overflow: hidden;
  position: relative;
  background: var(--surface-2);

  canvas {
    width: 100% !important;
    height: 100% !important;
    display: block;
    cursor: grab;
  }
`;

const Hint = styled.div`
  position: absolute;
  bottom: 9px;
  left: 0;
  right: 0;
  text-align: center;
  font-size: var(--text-sm);
  color: var(--ink-3);
  pointer-events: none;
`;

let maskCanvasCache: HTMLCanvasElement | null = null;
function getMaskCanvas(): HTMLCanvasElement {
  if (maskCanvasCache) return maskCanvasCache;
  const w = 320;
  const h = Math.round(320 * (5.2 / 4.2));
  const cvs = document.createElement('canvas');
  cvs.width = w;
  cvs.height = h;
  const ctx = cvs.getContext('2d')!;
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  SHIRT_POINTS.forEach(([px, py], i) => {
    const x = (px / 100) * w;
    const y = (py / 100) * h;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.closePath();
  ctx.fill();
  maskCanvasCache = cvs;
  return cvs;
}

function buildShirtGeometry(): THREE.BufferGeometry {
  const width = 4.2;
  const height = 5.2;
  const geom = new THREE.PlaneGeometry(width, height, 40, 48);
  geom.translate(0, height / 2, 0);
  const pos = geom.attributes.position;
  const uv = geom.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    const u = uv.getX(i);
    const v = uv.getY(i);
    const chest = 0.22 * Math.sin(v * Math.PI) * Math.cos((u - 0.5) * Math.PI);
    const folds = 0.045 * Math.sin(v * 22 + u * 4) * (1 - Math.abs(u - 0.5) * 1.3);
    pos.setZ(i, chest + folds);
  }
  geom.computeVertexNormals();
  return geom;
}

function buildShirtShape2D(): THREE.Shape {
  const shape = new THREE.Shape();
  const toXY = (px: number, py: number): [number, number] => [(px / 100 - 0.5) * 4.2, (1 - py / 100) * 5.2];
  SHIRT_POINTS.forEach(([px, py], i) => {
    const [x, y] = toXY(px, py);
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  });
  shape.closePath();
  return shape;
}

function hexToRgb(hex: string | null) {
  if (!hex) return { r: 150, g: 135, b: 110 };
  const m = hex.replace('#', '');
  return {
    r: parseInt(m.substring(0, 2), 16) || 150,
    g: parseInt(m.substring(2, 4), 16) || 135,
    b: parseInt(m.substring(4, 6), 16) || 110,
  };
}
function shadeColor(hex: string | null, amt: number) {
  const { r, g, b } = hexToRgb(hex);
  const clamp = (v: number) => Math.max(0, Math.min(255, v));
  return `rgb(${clamp(r + amt)},${clamp(g + amt)},${clamp(b + amt)})`;
}

interface ShirtViewer3DProps {
  shirt: Shirt;
}

export default function ShirtViewer3DLegacy({ shirt }: ShirtViewer3DProps) {
  const { t } = useT();
  const paneRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const pane = paneRef.current;
    if (!pane || !shirt.front) return;

    const baseColor = shirt.color || '#8a7a63';
    const width = pane.clientWidth;
    const height = pane.clientHeight;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(36, width / height, 0.1, 100);
    camera.position.set(0, 0.3, 9.5);

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    pane.appendChild(renderer.domElement);

    scene.add(new THREE.HemisphereLight(0xfff3e0, 0x15100a, 0.55));
    const key = new THREE.DirectionalLight(0xfff0dd, 1.05);
    key.position.set(3.5, 6, 5);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.camera.left = -4;
    key.shadow.camera.right = 4;
    key.shadow.camera.top = 4;
    key.shadow.camera.bottom = -4;
    key.shadow.camera.near = 1;
    key.shadow.camera.far = 15;
    key.shadow.bias = -0.002;
    scene.add(key);
    const rim = new THREE.DirectionalLight(0xd4a15e, 0.35);
    rim.position.set(-4, 2, -4);
    scene.add(rim);

    const group = new THREE.Group();
    scene.add(group);

    const maskTex = new THREE.CanvasTexture(getMaskCanvas());
    maskTex.wrapS = maskTex.wrapT = THREE.ClampToEdgeWrapping;

    const loader = new THREE.TextureLoader();
    const frontTex = loader.load(mediaUrl(shirt.front));
    frontTex.colorSpace = THREE.SRGBColorSpace;
    const frontMat = new THREE.MeshStandardMaterial({
      map: frontTex,
      alphaMap: maskTex,
      alphaTest: 0.5,
      side: THREE.DoubleSide,
      roughness: 0.92,
      metalness: 0.02,
    });
    const frontMesh = new THREE.Mesh(buildShirtGeometry(), frontMat);
    frontMesh.position.z = 0.06;
    frontMesh.castShadow = true;
    frontMesh.receiveShadow = true;
    group.add(frontMesh);

    const backGeom = buildShirtGeometry();
    const backPos = backGeom.attributes.position;
    for (let i = 0; i < backPos.count; i++) backPos.setZ(i, -backPos.getZ(i) * 0.7);
    backGeom.computeVertexNormals();
    const backTex = loader.load(mediaUrl(shirt.back || shirt.front));
    backTex.colorSpace = THREE.SRGBColorSpace;
    const backMat = new THREE.MeshStandardMaterial({
      map: backTex,
      alphaMap: maskTex,
      alphaTest: 0.5,
      side: THREE.DoubleSide,
      roughness: 0.92,
      metalness: 0.02,
      color: shirt.back ? 0xffffff : 0xd8d3c8,
    });
    const backMesh = new THREE.Mesh(backGeom, backMat);
    backMesh.position.z = -0.06;
    backMesh.rotation.y = Math.PI;
    backMesh.castShadow = true;
    backMesh.receiveShadow = true;
    group.add(backMesh);

    const wallGeom = new THREE.ExtrudeGeometry(buildShirtShape2D(), { depth: 0.12, bevelEnabled: false, steps: 1 });
    wallGeom.translate(0, 0, -0.06);
    const wallSideMat = new THREE.MeshStandardMaterial({ color: shadeColor(baseColor, -45), roughness: 1, metalness: 0 });
    const wallCapMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false });
    group.add(new THREE.Mesh(wallGeom, [wallSideMat, wallCapMat]));

    const collarGeom = new THREE.TorusGeometry(0.5, 0.055, 10, 24, Math.PI * 1.1);
    const collarMat = new THREE.MeshStandardMaterial({ color: shadeColor(baseColor, -30), roughness: 0.85 });
    const collar = new THREE.Mesh(collarGeom, collarMat);
    collar.rotation.x = Math.PI / 2;
    collar.position.set(0, 5.0, 0.04);
    collar.castShadow = true;
    group.add(collar);

    [-1, 1].forEach((side) => {
      const sleeveGeom = new THREE.CylinderGeometry(0.46, 0.3, 1.45, 14, 1, false);
      const sleeveMat = new THREE.MeshStandardMaterial({ color: shadeColor(baseColor, -12), roughness: 0.9 });
      const sleeve = new THREE.Mesh(sleeveGeom, sleeveMat);
      sleeve.position.set(side * 1.95, 3.65, 0);
      sleeve.rotation.z = side * 1.0;
      sleeve.rotation.x = 0.1;
      sleeve.castShadow = true;
      sleeve.receiveShadow = true;
      group.add(sleeve);
    });

    const hangerCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.85, 4.9, 0),
      new THREE.Vector3(-0.35, 5.55, 0),
      new THREE.Vector3(0, 5.32, 0),
      new THREE.Vector3(0.35, 5.55, 0),
      new THREE.Vector3(0.85, 4.9, 0),
    ]);
    const hangerGeom = new THREE.TubeGeometry(hangerCurve, 32, 0.035, 8, false);
    const hangerMat = new THREE.MeshStandardMaterial({ color: 0xc9a06a, metalness: 0.75, roughness: 0.3 });
    const hanger = new THREE.Mesh(hangerGeom, hangerMat);
    hanger.castShadow = true;
    group.add(hanger);
    const hookCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 5.32, 0),
      new THREE.Vector3(0.1, 5.75, 0.02),
      new THREE.Vector3(0, 6.05, 0),
    ]);
    group.add(new THREE.Mesh(new THREE.TubeGeometry(hookCurve, 16, 0.03, 8, false), hangerMat));

    const groundCanvas = document.createElement('canvas');
    groundCanvas.width = groundCanvas.height = 256;
    const gctx = groundCanvas.getContext('2d')!;
    const grad = gctx.createRadialGradient(128, 128, 10, 128, 128, 128);
    grad.addColorStop(0, 'rgba(0,0,0,0.45)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    gctx.fillStyle = grad;
    gctx.fillRect(0, 0, 256, 256);
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(6, 6),
      new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(groundCanvas), transparent: true, depthWrite: false })
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.3;
    group.add(ground);

    group.position.y = -2.6;
    group.rotation.x = 0.04;
    const baseY = group.position.y;

    let dragging = false;
    let lastX = 0;
    let lastY = 0;
    let rotX = group.rotation.x;
    let rotY = 0;
    let spinVel = 0.0018;

    const dom = renderer.domElement;
    dom.style.touchAction = 'none';

    const onPointerDown = (e: PointerEvent) => {
      dragging = true;
      lastX = e.clientX;
      lastY = e.clientY;
      dom.style.cursor = 'grabbing';
    };
    const onPointerUp = () => {
      dragging = false;
      dom.style.cursor = 'grab';
    };
    const onPointerMove = (e: PointerEvent) => {
      if (!dragging) return;
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      lastX = e.clientX;
      lastY = e.clientY;
      const deltaRot = dx * 0.008;
      rotY += deltaRot;
      spinVel = deltaRot;
      rotX = Math.max(-0.5, Math.min(0.5, rotX + dy * 0.006));
    };
    dom.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointermove', onPointerMove);

    const onResize = () => {
      const w = pane.clientWidth;
      const h = pane.clientHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', onResize);

    let t = 0;
    let raf = 0;
    function animate() {
      t += 0.016;
      if (!dragging) {
        spinVel += (0.0018 - spinVel) * 0.02;
        rotY += spinVel;
      }
      group.rotation.y = rotY;
      group.rotation.x = rotX + Math.sin(t * 0.7) * 0.01;
      group.rotation.z = Math.sin(t * 0.55) * 0.035;
      group.position.y = baseY + Math.sin(t * 0.9) * 0.045;
      renderer.render(scene, camera);
      raf = requestAnimationFrame(animate);
    }
    animate();

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointermove', onPointerMove);
      dom.removeEventListener('pointerdown', onPointerDown);
      scene.traverse((obj) => {
        if (!(obj instanceof THREE.Mesh)) return;
        obj.geometry.dispose();
        for (const mat of [obj.material].flat()) {
          mat.map?.dispose();
          mat.alphaMap?.dispose();
          mat.dispose();
        }
      });
      renderer.dispose();
      if (dom.parentNode) dom.parentNode.removeChild(dom);
    };
  }, [shirt.front, shirt.back, shirt.color]);

  return (
    <Pane ref={paneRef}>
      <Hint>{t('shirtDetail.viewerHint')}</Hint>
    </Pane>
  );
}
