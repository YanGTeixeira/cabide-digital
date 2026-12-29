import { spawn } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { cp, mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { UPLOAD_PREFIX, hasModel3d, modelDir, uploadDir } from './storage.js';

/**
 * Modelo 3D feito a partir das fotos. O trabalho pesado é dos scripts Python de
 * tools/3d; aqui ficam a fila (uma camisa por vez: o recorte usa uns 6 GB de
 * memória) e o ajuste da gola. Liga com MODEL3D=on.
 */
export type Model3dStatus = 'none' | 'queued' | 'working' | 'ready' | 'failed';
export type Side = 'f' | 'b';
export type Point = [number, number];
export interface NeckSide {
  image: string;
  width: number;
  height: number;
  neck: Point[];
}
export type Neck = { [K in Side]?: NeckSide };
export interface Photos {
  id: string;
  front: string | null;
  back: string | null;
  gallery: string[];
}

export const model3dEnabled = () => process.env.MODEL3D === 'on';
export const toolsDir = () => path.resolve(process.env.MODEL3D_TOOLS || path.join('..', 'tools', '3d'));
/** Recortes e marcações de cada camisa; permite refazer só a parte que mudou. */
const workDir = (id: string) => path.join(toolsDir(), 'trabalho', id);
const file = (url: string) => path.join(uploadDir(), path.basename(url));

const jobs = new Map<string, 'queued' | 'working' | 'failed'>();
let queue: Photos[] = [];
let running = false;

export const model3dStatus = (id: string): Model3dStatus => jobs.get(id) ?? (hasModel3d(id) ? 'ready' : 'none');
export const canAdjustNeck = (id: string) => model3dEnabled() && existsSync(path.join(modelDir(id), 'neck.json')) && existsSync(workDir(id));

function python(script: string, ...args: string[]) {
  return new Promise<void>((resolve, reject) => {
    const child = spawn('nice', ['-n', '10', 'python3', path.join(toolsDir(), script), ...args], { cwd: toolsDir() });
    let log = '';
    const keep = (chunk: Buffer) => (log = (log + chunk).slice(-1500));
    child.stdout.on('data', keep);
    child.stderr.on('data', keep);
    child.on('error', reject);
    child.on('close', (code) => (code === 0 ? resolve() : reject(new Error(`${script} falhou: ${log.trim()}`))));
  });
}

/** Gera (ou refaz) o modelo. O que já foi recortado é reaproveitado. */
export async function buildModel3d({ id, front, back, gallery }: Photos) {
  const own = (url: string | null) => (url?.startsWith(UPLOAD_PREFIX) ? file(url) : null);
  if (!own(front)) throw new Error('A camisa não tem foto da frente.');
  const dir = workDir(id);
  await mkdir(dir, { recursive: true });
  const list = path.join(dir, 'fotos.json');
  await writeFile(list, JSON.stringify([{ id, front: own(front), back: own(back) }]));
  await python('recorte.py', list, path.dirname(dir));
  // as fotos de detalhe só melhoram a definição: sem elas o modelo sai do mesmo jeito
  const photos = [front, back, ...gallery].map(own).filter((p): p is string => !!p);
  await python('detalhe.py', dir, ...photos).catch((err) => console.error(`[3d] ${id}: sem detalhe extra.`, err.message));
  await python('pontos.py', dir);
  await python('bake2.py', dir);
  await cp(path.join(dir, 'out'), modelDir(id), { recursive: true });
}

async function work() {
  if (running) return;
  running = true;
  for (let job = queue.shift(); job; job = queue.shift()) {
    const { id } = job;
    jobs.set(id, 'working');
    const failure = path.join(workDir(id), 'falhou');
    try {
      await rm(failure, { force: true });
      await buildModel3d(job);
      if (jobs.get(id) === 'working') jobs.delete(id);
    } catch (err) {
      console.error(`[3d] ${id}:`, err instanceof Error ? err.message : err);
      if (jobs.get(id) === 'working') jobs.set(id, 'failed');
      await writeFile(failure, '').catch(() => {});
    }
    // apagada no meio do caminho: não deixa sobras
    if (removed.delete(id)) await removeModel3d(id);
  }
  running = false;
}

const removed = new Set<string>();

export function queueModel3d(photos: Photos) {
  if (!model3dEnabled() || !photos.front) return;
  queue = [...queue.filter((j) => j.id !== photos.id), photos];
  jobs.set(photos.id, 'queued');
  void work();
}

/** Uma foto foi trocada: descarta o recorte e a marcação daquele lado. */
export async function forgetSide(id: string, side: Side) {
  const dir = workDir(id);
  if (!existsSync(dir)) return;
  const names = (await readdir(dir)).filter((n) => n.startsWith(`${side}.`) || n.startsWith(`${side}-`));
  await Promise.all([...names, 'pontos.json'].map((n) => rm(path.join(dir, n), { force: true })));
  const { [side]: _gone, completo: _full, ...rest } = await readFixes(id);
  await writeFile(path.join(dir, 'ajustes.json'), JSON.stringify(rest));
}

export async function removeModel3d(id: string) {
  queue = queue.filter((j) => j.id !== id);
  if (jobs.get(id) === 'working') removed.add(id);
  jobs.delete(id);
  await Promise.all([modelDir(id), workDir(id)].map((dir) => rm(dir, { recursive: true, force: true })));
}

async function readFixes(id: string): Promise<Record<string, any>> {
  return readFile(path.join(workDir(id), 'ajustes.json'), 'utf8').then(JSON.parse, () => ({}));
}

export function readNeck(id: string): Neck {
  const data = JSON.parse(readFileSync(path.join(modelDir(id), 'neck.json'), 'utf8')) as Record<Side, Omit<NeckSide, 'image'>>;
  const version = Math.round(Date.now() / 1000);
  return Object.fromEntries(
    Object.entries(data).map(([side, value]) => [side, { ...value, image: `${UPLOAD_PREFIX}3d/${id}/photo-${side}.webp?v=${version}` }])
  );
}

/** Guarda a gola marcada pela pessoa e põe o modelo na fila para refazer. */
export async function saveNeck(photos: Photos, necks: { [K in Side]?: Point[] }) {
  const fixes = await readFixes(photos.id);
  for (const side of ['f', 'b'] as const) {
    if (necks[side]) fixes[side] = { ...fixes[side], neck: necks[side] };
  }
  await writeFile(path.join(workDir(photos.id), 'ajustes.json'), JSON.stringify(fixes));
  queueModel3d(photos);
}

/** Na partida, retoma as camisas sem modelo; as que já falharam esperam um novo pedido. */
export function resumeModels3d(shirts: Photos[]) {
  for (const s of shirts) {
    if (hasModel3d(s.id)) continue;
    if (existsSync(path.join(workDir(s.id), 'falhou'))) jobs.set(s.id, 'failed');
    else queueModel3d(s);
  }
}
