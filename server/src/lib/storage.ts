import { randomUUID } from 'node:crypto';
import { existsSync, statSync } from 'node:fs';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { badRequest } from './errors.js';

/**
 * Armazenamento das fotos. Hoje grava em disco; pra ir pra S3/R2 basta
 * reimplementar `write` e `removeImage` — o resto do código só conhece a URL.
 *
 * Cada foto vira dois arquivos: <id>.webp (grande) e <id>_t.webp (miniatura).
 */
export const UPLOAD_PREFIX = '/uploads/';
const LARGE = 2000;
const THUMB = 520;

export function uploadDir() {
  return path.resolve(process.env.UPLOAD_DIR || 'uploads');
}

async function write(name: string, data: Buffer) {
  await mkdir(uploadDir(), { recursive: true });
  await writeFile(path.join(uploadDir(), name), data);
}

export async function storeImage(input: Buffer) {
  const id = randomUUID();
  let large: Buffer;
  let thumb: Buffer;
  let color: string;
  try {
    // rotate() sem argumentos aplica a orientação EXIF (fotos de celular)
    const source = sharp(input).rotate();
    large = await source.clone().resize(LARGE, LARGE, { fit: 'inside', withoutEnlargement: true }).webp({ quality: 86 }).toBuffer();
    thumb = await sharp(large).resize(THUMB, THUMB, { fit: 'inside', withoutEnlargement: true }).webp({ quality: 78 }).toBuffer();
    color = await centerColor(large);
  } catch {
    throw badRequest('Não foi possível ler essa imagem. Use JPG, PNG ou WebP.', 'bad_image');
  }
  await Promise.all([write(`${id}.webp`, large), write(`${id}_t.webp`, thumb)]);
  return { url: `${UPLOAD_PREFIX}${id}.webp`, color };
}

/** Cor média do miolo da foto, onde a camisa costuma estar (evita pegar o fundo). */
async function centerColor(image: Buffer): Promise<string> {
  const { width = 1, height = 1 } = await sharp(image).metadata();
  const region = {
    left: Math.floor(width * 0.3),
    top: Math.floor(height * 0.3),
    width: Math.max(1, Math.floor(width * 0.4)),
    height: Math.max(1, Math.floor(height * 0.4)),
  };
  const { data } = await sharp(image).extract(region).flatten().toColourspace('srgb').resize(1, 1).raw().toBuffer({ resolveWithObject: true });
  return `#${[data[0], data[1], data[2]].map((v) => v.toString(16).padStart(2, '0')).join('')}`;
}

export function thumbUrl(url: string | null): string | null {
  return url?.startsWith(UPLOAD_PREFIX) ? url.replace(/\.webp$/, '_t.webp') : url;
}

/** Modelo 3D preparado a partir das fotos: uploads/3d/<id da camisa>/. */
export const modelDir = (shirtId: string) => path.join(uploadDir(), '3d', shirtId);
export const hasModel3d = (shirtId: string) => existsSync(path.join(modelDir(shirtId), 'shape.json'));
/** Muda quando o modelo é refeito; o cliente usa para não mostrar o antigo. */
export const model3dVersion = (shirtId: string) => statSync(path.join(modelDir(shirtId), 'shape.json'), { throwIfNoEntry: false })?.mtimeMs ?? 0;

export async function removeImage(url: string) {
  if (!url.startsWith(UPLOAD_PREFIX)) return;
  const name = path.basename(url);
  await Promise.all(
    [name, name.replace(/\.webp$/, '_t.webp')].map((n) => rm(path.join(uploadDir(), n), { force: true }))
  );
}
