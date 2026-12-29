import { randomUUID } from 'node:crypto';
import { existsSync, statSync } from 'node:fs';
import { mkdir, readFile, readdir, rename, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import express, { type RequestHandler } from 'express';
import mongoose from 'mongoose';
import sharp from 'sharp';
import { badRequest } from './errors.js';

/**
 * Armazenamento das fotos e dos modelos 3D, numa pasta só (UPLOAD_DIR).
 *
 * Com STORAGE=mongo, o que vale é a cópia guardada no banco (GridFS) e a pasta vira cache:
 * serve pra hospedagem que apaga o disco a cada reinício. O que falta é buscado quando pedem.
 *
 * Cada foto vira dois arquivos: <id>.webp (grande) e <id>_t.webp (miniatura).
 */
export const UPLOAD_PREFIX = '/uploads/';
const LARGE = 2000;
const THUMB = 520;
const FORMATS = ['jpeg', 'png', 'webp', 'gif', 'heif', 'tiff']; // sem SVG: ele pode mandar o servidor abrir outros arquivos

// hospedagem gratuita tem pouca memória; o cache do sharp não ajuda quem trata cada foto uma vez
sharp.cache(false);
sharp.concurrency(2);

export function uploadDir() {
  return path.resolve(process.env.UPLOAD_DIR || 'uploads');
}

// ——— cópia no banco
export const inDatabase = () => process.env.STORAGE === 'mongo';
const BUCKET = 'arquivos';
type Db = mongoose.mongo.Db;
const ownDb = () => mongoose.connection.db!;
const bucket = (db: Db) => new mongoose.mongo.GridFSBucket(db, { bucketName: BUCKET });

async function forget(db: Db, filter: object) {
  const files = bucket(db);
  for (const { _id } of await files.find(filter).toArray()) await files.delete(_id).catch(() => {}); // outro pedido já apagou
}

/** Guarda o arquivo e só depois descarta a versão anterior. */
export async function putInDatabase(name: string, data: Buffer, db = ownDb()) {
  const upload = bucket(db).openUploadStream(name);
  await new Promise<void>((resolve, reject) => {
    upload.on('finish', resolve).on('error', reject);
    upload.end(data);
  });
  await forget(db, { filename: name, _id: { $ne: upload.id } });
}

const fetching = new Map<string, Promise<boolean>>();
/** Traz do banco pra pasta. Devolve se o arquivo existe. */
export function fetchFile(name: string): Promise<boolean> {
  const target = path.join(uploadDir(), name);
  if (existsSync(target)) return Promise.resolve(true);
  if (!inDatabase()) return Promise.resolve(false);
  let job = fetching.get(name);
  if (!job) {
    job = (async () => {
      const [file] = await bucket(ownDb()).find({ filename: name }).sort({ uploadDate: -1 }).limit(1).toArray();
      if (!file) return false;
      const chunks: Buffer[] = [];
      for await (const chunk of bucket(ownDb()).openDownloadStream(file._id)) chunks.push(chunk as Buffer);
      await mkdir(path.dirname(target), { recursive: true });
      // ninguém lê pela metade: só ganha o nome quando está inteiro
      const partial = `${target}.${randomUUID()}`;
      await writeFile(partial, Buffer.concat(chunks));
      await rename(partial, target);
      return true;
    })().finally(() => fetching.delete(name));
    fetching.set(name, job);
  }
  return job;
}

const FILE = /^(?:3d\/[0-9a-f]{24}\/)?[\w-]+\.(?:webp|json)$/i;
/** Entrega as fotos. O nome nunca muda de conteúdo (ou leva ?v=): pode ficar em cache pra sempre. */
export function serveUploads(): RequestHandler[] {
  const files = express.static(uploadDir(), { immutable: true, maxAge: '1y', index: false, redirect: false });
  const fromDatabase: RequestHandler = async (req, _res, next) => {
    const name = req.path.slice(1);
    if (inDatabase() && FILE.test(name)) await fetchFile(name);
    next();
  };
  return [fromDatabase, files];
}

// ——— fotos
async function write(name: string, data: Buffer) {
  await mkdir(uploadDir(), { recursive: true });
  await writeFile(path.join(uploadDir(), name), data);
  if (inDatabase()) await putInDatabase(name, data);
}

/** Poucas fotos por vez: abrir várias de celular juntas estoura a memória. */
let free = 2;
const waiting: (() => void)[] = [];
async function inTurn<T>(work: () => Promise<T>): Promise<T> {
  if (free > 0) free--;
  else await new Promise<void>((resolve) => waiting.push(resolve));
  try {
    return await work();
  } finally {
    const next = waiting.shift();
    if (next) next();
    else free++;
  }
}

export async function storeImage(input: Buffer) {
  const id = randomUUID();
  const { large, thumb, color } = await inTurn(async () => {
    try {
      const options = { limitInputPixels: 120_000_000 };
      const { format } = await sharp(input, options).metadata();
      if (!FORMATS.includes(format ?? '')) throw new Error('formato');
      // rotate() sem argumentos aplica a orientação EXIF (fotos de celular); o resto do EXIF, como o GPS, não é gravado
      const large = await sharp(input, options).rotate().resize(LARGE, LARGE, { fit: 'inside', withoutEnlargement: true }).webp({ quality: 86 }).toBuffer();
      const thumb = await sharp(large).resize(THUMB, THUMB, { fit: 'inside', withoutEnlargement: true }).webp({ quality: 78 }).toBuffer();
      return { large, thumb, color: await centerColor(large) };
    } catch {
      throw badRequest('Não foi possível ler essa imagem. Use JPG, PNG ou WebP.', 'bad_image');
    }
  });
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

/** Os dois arquivos de uma foto. */
export const filesOf = (url: string) => [path.basename(url), path.basename(url).replace(/\.webp$/, '_t.webp')];

export async function removeImage(url: string) {
  if (!url.startsWith(UPLOAD_PREFIX)) return;
  const names = filesOf(url);
  await Promise.all(names.map((n) => rm(path.join(uploadDir(), n), { force: true })));
  if (inDatabase()) await forget(ownDb(), { filename: { $in: names } });
}

// ——— modelos 3D: uploads/3d/<id da camisa>/
export const modelDir = (shirtId: string) => path.join(uploadDir(), '3d', shirtId);
/** Com as fotos no banco, a pasta não diz o que existe: a lista fica aqui e é atualizada de tempos em tempos. */
let models = new Map<string, number>();
export const hasModel3d = (shirtId: string) => (inDatabase() ? models.has(shirtId) : existsSync(path.join(modelDir(shirtId), 'shape.json')));
/** Muda quando o modelo é refeito; o cliente usa para não mostrar o antigo. */
export const model3dVersion = (shirtId: string) =>
  inDatabase() ? (models.get(shirtId) ?? 0) : (statSync(path.join(modelDir(shirtId), 'shape.json'), { throwIfNoEntry: false })?.mtimeMs ?? 0);

export async function refreshModels() {
  if (!inDatabase()) return;
  const found = await bucket(ownDb()).find({ filename: /^3d\/[0-9a-f]{24}\/shape\.json$/ }).project<{ filename: string; uploadDate: Date }>({ filename: 1, uploadDate: 1 }).toArray();
  const now = new Map<string, number>();
  for (const { filename, uploadDate } of found) {
    const id = filename.split('/')[1];
    now.set(id, Math.max(now.get(id) ?? 0, uploadDate.getTime()));
  }
  // refeito em outra máquina: o que está na pasta ficou velho
  for (const [id, version] of models) if (now.get(id) !== version) await rm(modelDir(id), { recursive: true, force: true });
  models = now;
}

/** Leva pro banco um modelo que já está na pasta. O shape.json vai por último: é ele que diz que o modelo existe. */
export async function publishModel(shirtId: string, dir = modelDir(shirtId), db = ownDb()) {
  const names = (await readdir(dir)).sort((a, b) => +(a === 'shape.json') - +(b === 'shape.json'));
  for (const name of names) await putInDatabase(`3d/${shirtId}/${name}`, await readFile(path.join(dir, name)), db);
  if (db !== ownDb()) return;
  // já se sabe a versão: a próxima atualização não joga fora o que está na pasta
  const [shape] = await bucket(db).find({ filename: `3d/${shirtId}/shape.json` }).sort({ uploadDate: -1 }).limit(1).toArray();
  if (shape) models.set(shirtId, shape.uploadDate.getTime());
}

export async function removeModelFiles(shirtId: string) {
  await rm(modelDir(shirtId), { recursive: true, force: true });
  if (!inDatabase()) return;
  models.delete(shirtId);
  await forget(ownDb(), { filename: { $regex: `^3d/${shirtId}/` } });
}
