import type { Shirt, Wall } from '@/types';
import { mediaUrl } from '@/utils/api';
import { WALLS } from '@/utils/rooms';

/**
 * Imagem em pé, no tamanho dos stories. Os aplicativos cobrem uns 250 px no alto e
 * 340 embaixo com o nome e a barra de resposta: ali só tem parede e piso.
 */
export const POSTER = { width: 1080, height: 1920 };
export const FRAME = { top: 232, width: 820, height: 930 };
export const SKIRTING = 1715; // onde a parede encontra o piso
const LEFT = (POSTER.width - FRAME.width) / 2;
const TEXT_TOP = FRAME.top + FRAME.height + 56;
const TEXT_BOTTOM = 1590;

export interface Scene {
  paint(wall: Wall, side: 'front' | 'back'): CanvasImageSource;
  dispose(): void;
}
export interface PosterText {
  title: string;
  facts: string[];
  phrase: string;
  museum: string;
}

/** Sem 3D (camisa ou aparelho), a foto vai emoldurada na mesma parede. */
export async function createPhotoScene(shirt: Shirt): Promise<Scene> {
  const load = (url: string | null) =>
    new Promise<HTMLImageElement | null>((resolve, reject) => {
      if (!url) return resolve(null);
      const image = new Image();
      image.crossOrigin = 'anonymous';
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error('foto'));
      image.src = mediaUrl(url);
    });
  const [front, back] = await Promise.all([load(shirt.front), load(shirt.back)]);
  const canvas = Object.assign(document.createElement('canvas'), POSTER);
  const ctx = canvas.getContext('2d')!;
  return {
    paint(wall, side) {
      ctx.fillStyle = WALLS[wall].color;
      ctx.fillRect(0, 0, POSTER.width, POSTER.height);
      const light = ctx.createRadialGradient(540, 560, 100, 540, 700, 1250);
      light.addColorStop(0, 'rgba(255,236,205,.28)');
      light.addColorStop(0.5, 'rgba(0,0,0,0)');
      light.addColorStop(1, 'rgba(0,0,0,.45)');
      ctx.fillStyle = light;
      ctx.fillRect(0, 0, POSTER.width, POSTER.height);
      ctx.fillStyle = '#5b3f2b';
      ctx.fillRect(0, SKIRTING, POSTER.width, POSTER.height);
      ctx.fillStyle = 'rgba(0,0,0,.35)';
      ctx.fillRect(0, SKIRTING - 70, POSTER.width, 70);

      const image = (side === 'back' && back) || front;
      ctx.save();
      ctx.shadowColor = 'rgba(0,0,0,.5)';
      ctx.shadowBlur = 50;
      ctx.shadowOffsetY = 26;
      ctx.fillStyle = '#c9ad7f';
      ctx.fillRect(LEFT, FRAME.top, FRAME.width, FRAME.height);
      ctx.restore();
      ctx.fillStyle = '#f8f6f1';
      ctx.fillRect(LEFT + 12, FRAME.top + 12, FRAME.width - 24, FRAME.height - 24);
      if (image) {
        const [w, h] = [FRAME.width - 84, FRAME.height - 84];
        const scale = Math.min(w / image.width, h / image.height);
        ctx.drawImage(image, 540 - (image.width * scale) / 2, FRAME.top + FRAME.height / 2 - (image.height * scale) / 2, image.width * scale, image.height * scale);
      }
      return canvas;
    },
    dispose: () => {},
  };
}

const FONT = '"Archivo Variable", system-ui, sans-serif';
/** O canvas não espera a letra do site chegar: é preciso pedir antes. */
export const posterFonts = () => Promise.all([400, 600, 750].map((w) => document.fonts.load(`${w} 40px ${FONT}`))).catch(() => {});

function wrap(ctx: CanvasRenderingContext2D, text: string, width: number) {
  const rows: string[] = [];
  for (const line of text.split('\n')) {
    let row = '';
    for (let word of line.split(/\s+/).filter(Boolean)) {
      const next = row ? `${row} ${word}` : word;
      if (ctx.measureText(next).width <= width) {
        row = next;
        continue;
      }
      if (row) rows.push(row);
      // palavra maior que a linha: corta onde couber
      while (ctx.measureText(word).width > width) {
        let n = word.length;
        while (n > 1 && ctx.measureText(word.slice(0, n)).width > width) n--;
        rows.push(word.slice(0, n));
        word = word.slice(n);
      }
      row = word;
    }
    if (row) rows.push(row);
  }
  return rows;
}

const HANGER = new Path2D('M12 9V7.800c0-.9.600-1.300 1.200-1.800a2 2 0 1 0-3.200-1.600 M12 9l9 6.800a1.200 1.200 0 0 1-.7 2.200H3.700a1.200 1.200 0 0 1-.7-2.200z');

/** O cenário com o texto aplicado na parede, como o de uma exposição. */
export function composePoster(canvas: HTMLCanvasElement, scene: Scene, wall: Wall, side: 'front' | 'back', { title, facts, phrase, museum }: PosterText) {
  Object.assign(canvas, POSTER);
  const ctx = canvas.getContext('2d')!;
  ctx.drawImage(scene.paint(wall, side), 0, 0);
  const [ink, soft] = WALLS[wall].dark ? ['#f6f1e7', 'rgba(246,241,231,.82)'] : ['#1c2329', '#424c55'];
  ctx.textBaseline = 'alphabetic';

  // encolhe junto até caber entre a moldura e a assinatura; se ficaria miúdo demais, saem os últimos detalhes
  let shown = facts.length;
  for (let k = 1; ; k -= 0.05) {
    if (k < 0.7 && shown > 1) [k, shown] = [1, shown - 1];
    const blocks = [
      { text: title, font: `750 ${76 * k}px`, stretch: 'semi-expanded', line: 82 * k, gap: 0, color: ink },
      ...facts.slice(0, shown).map((text, i) => ({ text, font: `${i ? 400 : 600} ${40 * k}px`, stretch: 'normal', line: 52 * k, gap: i ? 0 : 10 * k, color: soft })),
      { text: phrase.trim(), font: `400 ${42 * k}px`, stretch: 'normal', line: 56 * k, gap: 26 * k, color: ink },
    ].filter((b) => b.text);
    const setFont = (b: (typeof blocks)[number]) => (ctx.font = `${b.stretch} ${b.font} ${FONT}`);
    const laid = blocks.map((b) => (setFont(b), { ...b, rows: wrap(ctx, b.text, FRAME.width) }));
    const height = laid.reduce((sum, b) => sum + b.gap + b.rows.length * b.line, 0);
    if (height > TEXT_BOTTOM - TEXT_TOP - 70 && k > 0.45) continue;
    let y = TEXT_TOP;
    for (const b of laid) {
      setFont(b);
      ctx.fillStyle = b.color;
      y += b.gap;
      for (const row of b.rows) ctx.fillText(row, LEFT, (y += b.line) - b.line * 0.24);
    }
    break;
  }

  ctx.fillStyle = soft;
  ctx.font = `semi-expanded 750 32px ${FONT}`;
  ctx.fillText('Cabide Digital', LEFT + 54, TEXT_BOTTOM);
  const brand = ctx.measureText('Cabide Digital').width;
  ctx.font = `400 30px ${FONT}`;
  ctx.textAlign = 'right';
  ctx.fillText(museum, LEFT + FRAME.width, TEXT_BOTTOM, FRAME.width - brand - 90);
  ctx.textAlign = 'left';
  ctx.save();
  ctx.translate(LEFT - 4, TEXT_BOTTOM - 34);
  ctx.scale(1.9, 1.9);
  ctx.strokeStyle = soft;
  ctx.lineWidth = 1.8;
  ctx.lineCap = ctx.lineJoin = 'round';
  ctx.stroke(HANGER);
  ctx.restore();
}
