import * as THREE from 'three';
import type { Ink, Spot } from '@/types';
import type { ShirtShape } from './buildShirt';
import type { Cover } from './cloth';

/**
 * Refaz uma assinatura na camisa. A tinta é sempre a da foto: primeiro ela some
 * atrás de um pedaço de tecido "limpo", tirado do que está em volta, e depois é
 * descoberta seguindo o traço que o dono fez por cima.
 */
const LONGEST_PAUSE = 260; // entre um traço e outro
const FASTEST = 1400;
const SLOWEST = 6500;

/** Põe os traços em sequência, sem pausas longas, numa duração agradável de ver. */
function schedule(strokes: Ink['strokes']) {
  let clock = 0;
  let last = strokes[0][0][2];
  const timed = strokes.map((stroke, s) =>
    stroke.map(([x, y, t], i) => {
      const pause = Math.max(0, t - last);
      clock += s && !i ? Math.min(pause, LONGEST_PAUSE) : Math.min(pause, 120);
      last = t;
      return [x, y, clock] as const;
    })
  );
  const scale = THREE.MathUtils.clamp(clock, FASTEST, SLOWEST) / Math.max(1, clock);
  return { timed: timed.map((stroke) => stroke.map(([x, y, t]) => [x, y, t * scale] as const)), duration: clock * scale };
}

function makeCanvas(width: number, height: number) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width));
  canvas.height = Math.max(1, Math.round(height));
  const ctx = canvas.getContext('2d')!;
  ctx.lineCap = ctx.lineJoin = 'round';
  return { canvas, ctx };
}

/** Preenche as partes transparentes com a média do que está em volta, do grosso pro fino. */
function fillHoles(source: HTMLCanvasElement) {
  const levels = [source];
  while (Math.min(levels[0].width, levels[0].height) > 2) {
    const { canvas, ctx } = makeCanvas(levels[0].width / 2, levels[0].height / 2);
    ctx.drawImage(levels[0], 0, 0, canvas.width, canvas.height);
    levels.unshift(canvas);
  }
  for (let i = 1; i < levels.length; i++) {
    const ctx = levels[i].getContext('2d')!;
    ctx.globalCompositeOperation = 'destination-over';
    ctx.drawImage(levels[i - 1], 0, 0, levels[i].width, levels[i].height);
  }
}

export function createSignature(image: HTMLImageElement, shape: ShirtShape, ink: Ink, cover: Cover) {
  const [half, top, height] = shape.frame;
  const unit = image.width / (half * 2); // pixels da textura por medida do molde
  const { timed, duration } = schedule(ink.strokes);
  const points = ink.strokes.flat();
  const pad = ink.width * 4 + 4;
  const [xs, ys] = [points.map((p) => p[0]), points.map((p) => p[1])];
  const box = { x: Math.min(...xs) - pad, y: Math.min(...ys) - pad, w: 0, h: 0 };
  box.w = Math.max(...xs) + pad - box.x;
  box.h = Math.max(...ys) + pad - box.y;
  const scale = unit * Math.min(1, 1024 / (Math.max(box.w, box.h) * unit));

  type Ctx = CanvasRenderingContext2D;
  /** Desenha os traços até o instante `until` e devolve onde está a ponta da caneta. */
  const trace = (ctx: Ctx, width: number, until = Infinity) => {
    let tip = timed[0][0] as readonly [number, number, number];
    ctx.lineWidth = width * scale;
    ctx.beginPath();
    for (const stroke of timed) {
      if (stroke[0][2] > until) break;
      const at = ([x, y]: readonly number[]) => [(x - box.x) * scale, (y - box.y) * scale] as const;
      ctx.moveTo(...at(stroke[0]));
      ctx.lineTo(...at(stroke[0])); // um ponto só também marca
      tip = stroke[0];
      for (let i = 1; i < stroke.length; i++) {
        const [a, b] = [stroke[i - 1], stroke[i]];
        const k = b[2] <= until ? 1 : (until - a[2]) / (b[2] - a[2] || 1);
        tip = [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, until];
        ctx.lineTo(...at(tip));
        if (k < 1) break;
      }
    }
    ctx.stroke();
    return tip;
  };

  const clean = makeCanvas(box.w * scale, box.h * scale);
  clean.ctx.drawImage(image, (box.x + half) * unit, (box.y + top) * unit, box.w * unit, box.h * unit, 0, 0, clean.canvas.width, clean.canvas.height);
  clean.ctx.globalCompositeOperation = 'destination-out';
  trace(clean.ctx, ink.width * 2.1);
  clean.ctx.globalCompositeOperation = 'source-over';
  fillHoles(clean.canvas);

  const mask = makeCanvas(clean.canvas.width, clean.canvas.height);
  const hidden = makeCanvas(clean.canvas.width, clean.canvas.height);
  // borda macia, pra emenda não aparecer no tecido
  for (const [width, alpha] of [[2, 0.3], [1.75, 0.45], [1.5, 1]]) {
    hidden.ctx.strokeStyle = `rgba(255,255,255,${alpha})`;
    trace(hidden.ctx, ink.width * width);
  }
  const texture = (canvas: HTMLCanvasElement, space: string) => {
    const t = new THREE.CanvasTexture(canvas);
    t.colorSpace = space as THREE.ColorSpace;
    t.generateMipmaps = false;
    t.minFilter = THREE.LinearFilter;
    return t;
  };
  const cleanTexture = texture(clean.canvas, THREE.SRGBColorSpace);
  const maskTexture = texture(mask.canvas, THREE.NoColorSpace);

  return {
    duration,
    /** Descobre a tinta até o instante `ms`; devolve a ponta da caneta, no molde. */
    draw(ms: number) {
      const { ctx, canvas } = mask;
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = ctx.strokeStyle = '#000';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      const done = ms >= duration;
      let tip = timed[0][0] as readonly [number, number, number];
      if (!done) {
        ctx.drawImage(hidden.canvas, 0, 0);
        if (ms > 0) tip = trace(ctx, ink.width * 2.2, ms);
      }
      maskTexture.needsUpdate = true;
      return done ? null : { x: tip[0], y: tip[1] };
    },
    attach() {
      cover.uClean.value = cleanTexture;
      cover.uMask.value = maskTexture;
      cover.uCoverRect.value.set((box.x + half) / (half * 2), 1 - (box.y + box.h + top) / height, box.w / (half * 2), box.h / height);
      cover.uCovering.value = 1;
    },
    dispose() {
      cover.uCovering.value = 0;
      cover.uClean.value = cover.uMask.value = null;
      cleanTexture.dispose();
      maskTexture.dispose();
    },
  };
}

/** Centro e largura da assinatura, pra câmera enquadrar. */
export function inkFrame(ink: Ink, side: Spot['side']) {
  const points = ink.strokes.flat();
  const [xs, ys] = [points.map((p) => p[0]), points.map((p) => p[1])];
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  return { spot: { side, x: (x0 + x1) / 2, y: (y0 + y1) / 2 }, size: Math.max(x1 - x0, (y1 - y0) * 1.4) };
}
