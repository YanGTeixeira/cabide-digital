import 'dotenv/config';
import { createApp } from './app.js';
import { connectDB } from './db.js';
import mongoose from 'mongoose';
import { model3dEnabled, resumeModels3d } from './lib/model3d.js';
import { hasSite } from './lib/site.js';
import { inDatabase, refreshModels } from './lib/storage.js';
import { purgeAbandonedImages } from './models/Image.js';
import { Shirt, photosOf } from './models/Shirt.js';

const PORT = Number(process.env.PORT) || 4000;

function checkSecret() {
  const secret = process.env.JWT_SECRET;
  if (!secret) throw new Error('JWT_SECRET não definido. Copie server/.env.example para server/.env e ajuste.');
  // com um segredo conhecido, qualquer um fabrica o login de qualquer conta
  if (process.env.NODE_ENV === 'production' && (secret.length < 32 || /troque|segredo|secret|change/i.test(secret)))
    throw new Error('JWT_SECRET fraco demais para produção. Gere um com: openssl rand -hex 32');
}

async function main() {
  checkSecret();
  await connectDB();
  await refreshModels();
  const host = process.env.HOST; // sem isso, todas as interfaces
  const ready = () => console.log(`[server] Cabide API rodando em http://localhost:${PORT}${hasSite() ? ' (com o site)' : ''}`);
  const server = host ? createApp().listen(PORT, host, ready) : createApp().listen(PORT, ready);

  const purge = () => purgeAbandonedImages().catch((err) => console.error('[images] Falha na limpeza:', err));
  purge();
  setInterval(purge, 6 * 3_600_000).unref();
  if (inDatabase()) setInterval(() => refreshModels().catch((err) => console.error('[3d] Falha ao procurar modelos:', err)), 60_000).unref();

  if (model3dEnabled()) {
    const shirts = await Shirt.find({ front: /^\/uploads\// }, 'front back gallery autographs.photo points.photo').sort({ _id: -1 }).lean();
    resumeModels3d(shirts.map(photosOf));
  }

  // termina o que está em andamento antes de sair
  const stop = () => {
    server.close(() => void mongoose.disconnect().finally(() => process.exit(0)));
    setTimeout(() => process.exit(0), 8000).unref();
  };
  process.once('SIGTERM', stop);
  process.once('SIGINT', stop);
}

main().catch((err) => {
  console.error('[server] Falha ao iniciar:', err.message);
  process.exit(1);
});
