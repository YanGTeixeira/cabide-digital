import * as THREE from 'three';

const FONT = '"Archivo Variable", system-ui, sans-serif';

function paint(width: number, height: number, draw: (ctx: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas');
  Object.assign(canvas, { width, height });
  draw(canvas.getContext('2d')!);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

/** Mancha de luz macia. */
export const poolTexture = () =>
  paint(256, 256, (ctx) => {
    const glow = ctx.createRadialGradient(128, 112, 0, 128, 124, 124);
    glow.addColorStop(0, 'rgba(255,255,255,1)');
    glow.addColorStop(0.45, 'rgba(255,255,255,.5)');
    glow.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, 256, 256);
  });

/** Parede: a luz morre perto do piso e do teto. */
export const washTexture = () =>
  paint(4, 512, (ctx) => {
    const shade = ctx.createLinearGradient(0, 0, 0, 512);
    for (const [at, light] of [[0, 150], [0.12, 205], [0.4, 252], [0.75, 236], [0.95, 188], [1, 140]]) shade.addColorStop(at, `rgb(${light},${light},${light})`);
    ctx.fillStyle = shade;
    ctx.fillRect(0, 0, 4, 512);
  });

/** Teto com claraboias leitosas no meio; uma repetição por camisa. */
export const ceilingTexture = () => {
  const texture = paint(512, 192, (ctx) => {
    ctx.fillStyle = '#2b2927';
    ctx.fillRect(0, 0, 512, 192);
    const spill = ctx.createLinearGradient(0, 0, 512, 0);
    for (const [at, a] of [[0.08, 0], [0.34, 0.5], [0.66, 0.5], [0.92, 0]]) spill.addColorStop(at, `rgba(196,180,158,${a})`);
    ctx.fillStyle = spill;
    ctx.fillRect(0, 0, 512, 192);
    const sky = ctx.createLinearGradient(176, 0, 336, 0);
    for (const [at, c] of [[0, '#e6ddcd'], [0.5, '#fffaf0'], [1, '#e6ddcd']] as const) sky.addColorStop(at, c);
    ctx.fillStyle = sky;
    ctx.fillRect(180, 14, 152, 164);
    ctx.fillStyle = 'rgba(50,45,40,.55)';
    ctx.fillRect(254, 14, 4, 164);
  });
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  return texture;
};

/** Letreiro com fundo transparente, do tamanho do texto. */
export function signTexture(lines: { text: string; size: number; weight: number }[], color: string, max = 1900) {
  const probe = document.createElement('canvas').getContext('2d')!;
  const font = (l: (typeof lines)[number]) => `${l.weight} ${l.size}px ${FONT}`;
  const rows = lines.flatMap((line) => {
    probe.font = font(line);
    const out = [''];
    for (const word of line.text.split(/\s+/)) {
      const next = `${out[out.length - 1]} ${word}`.trim();
      if (out[out.length - 1] && probe.measureText(next).width > max) out.push(word);
      else out[out.length - 1] = next;
    }
    return out.map((text) => ({ ...line, text }));
  });
  const width = Math.ceil(Math.min(2040, Math.max(...rows.map((r) => ((probe.font = font(r)), probe.measureText(r.text).width))) + 24));
  const height = Math.ceil(rows.reduce((sum, r) => sum + r.size * 1.22, 0) + 16);
  const map = paint(width, height, (ctx) => {
    ctx.fillStyle = color;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    let y = 8;
    for (const row of rows) {
      ctx.font = font(row);
      ctx.fillText(row.text, width / 2, y + row.size * 0.61, width - 8);
      y += row.size * 1.22;
    }
  });
  return { map, ratio: width / height };
}

/** Plaquinha na parede: só o nome; o texto inteiro aparece na página. */
export const plaqueTexture = (name: string, facts: string) =>
  paint(384, 256, (ctx) => {
    ctx.fillStyle = '#f8f6f1';
    ctx.fillRect(0, 0, 384, 256);
    ctx.fillStyle = '#1c2329';
    ctx.font = `700 40px ${FONT}`;
    const rows = [''];
    for (const word of name.split(/\s+/)) {
      const next = `${rows[rows.length - 1]} ${word}`.trim();
      if (rows[rows.length - 1] && ctx.measureText(next).width > 328) rows.push(word);
      else rows[rows.length - 1] = next;
    }
    rows.slice(0, 3).forEach((row, i) => ctx.fillText(row, 28, 66 + i * 46, 328));
    ctx.fillStyle = '#4a5560';
    ctx.font = `400 30px ${FONT}`;
    ctx.fillText(facts, 28, 74 + Math.min(3, rows.length) * 46, 328);
  });
