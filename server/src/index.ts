import 'dotenv/config';
import { createApp } from './app.js';
import { connectDB } from './db.js';
import { model3dEnabled, resumeModels3d } from './lib/model3d.js';
import { purgeAbandonedImages } from './models/Image.js';
import { Shirt, photosOf } from './models/Shirt.js';

const PORT = Number(process.env.PORT) || 4000;

async function main() {
  if (!process.env.JWT_SECRET) throw new Error('JWT_SECRET não definido. Copie server/.env.example para server/.env e ajuste.');
  await connectDB();
  createApp().listen(PORT, () => console.log(`[server] Cabide API rodando em http://localhost:${PORT}`));

  const purge = () => purgeAbandonedImages().catch((err) => console.error('[images] Falha na limpeza:', err));
  purge();
  setInterval(purge, 6 * 3_600_000).unref();

  if (model3dEnabled()) {
    const shirts = await Shirt.find({ front: /^\/uploads\// }, 'front back gallery autographs.photo points.photo').sort({ _id: -1 }).lean();
    resumeModels3d(shirts.map(photosOf));
  }
}

main().catch((err) => {
  console.error('[server] Falha ao iniciar:', err.message);
  process.exit(1);
});
