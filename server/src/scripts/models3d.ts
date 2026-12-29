/**
 * Gera na hora o modelo 3D das camisas que ainda não têm, a partir das fotos.
 * Uso: npm run 3d            todas que faltam
 *      npm run 3d -- <id>    só essas (refaz mesmo se já existir)
 *      npm run 3d -- --vigiar   fica ligado e gera o que for aparecendo; é o par do MODEL3D=remoto,
 *                               quando o site está numa hospedagem sem força pra isso
 * Com MODEL3D=on no .env o servidor já faz isso sozinho a cada cadastro.
 */
import 'dotenv/config';
import mongoose from 'mongoose';
import { connectDB } from '../db.js';
import { buildModel3d } from '../lib/model3d.js';
import { hasModel3d, refreshModels } from '../lib/storage.js';
import { Shirt, photosOf } from '../models/Shirt.js';

async function run() {
  const watch = process.argv.includes('--vigiar');
  const only = process.argv.slice(2).filter((a) => !a.startsWith('--'));
  await connectDB();
  if (!watch) return generate(only);
  console.log('[3d] De olho nas camisas novas. Ctrl+C para parar.');
  const failed = new Map<string, string>(); // com as mesmas fotos, falharia de novo
  for (;;) {
    await generate(only, failed).catch((err) => console.error('[3d]', err instanceof Error ? err.message : err));
    await new Promise((resolve) => setTimeout(resolve, 20_000));
  }
}

async function generate(only: string[], failed?: Map<string, string>) {
  await refreshModels();
  const shirts = await Shirt.find(only.length ? { _id: { $in: only } } : { front: /^\/uploads\// }, 'name year front back gallery autographs.photo points.photo').lean();
  const photos = (s: (typeof shirts)[number]) => JSON.stringify(photosOf(s));
  const pending = shirts.filter((s) => only.length || (!hasModel3d(s._id.toString()) && failed?.get(s._id.toString()) !== photos(s)));
  if (pending.length || !failed) console.log(`[3d] ${pending.length} camisa(s) para gerar.`);
  for (const [i, s] of pending.entries()) {
    const label = `${i + 1}/${pending.length} ${s.name} (${s.year ?? 'sem ano'})`;
    try {
      await buildModel3d(photosOf(s));
      console.log(`[3d] ${label}: pronta`);
    } catch (err) {
      console.error(`[3d] ${label}:`, err instanceof Error ? err.message : err);
      failed?.set(s._id.toString(), photos(s));
      process.exitCode = 1;
    }
  }
}

run()
  .catch((err) => {
    console.error('[3d]', err instanceof Error ? err.message : err);
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());
