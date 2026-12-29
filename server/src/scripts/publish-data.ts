/**
 * Leva UMA conta deste computador para o banco que vai ao ar, com camisas, salas, publicações, fotos e 3D.
 * Uso: DESTINO_URI=... [DESTINO_PASTA=...] npm run publish-data -- email@da.conta
 *
 * Com DESTINO_PASTA, as fotos vão para essa pasta; sem, vão para dentro do banco (STORAGE=mongo).
 * As outras contas ficam: cada pessoa decide se quer entrar. Por isso também não vão amigos,
 * mensagens, nem comentários e curtidas de outras pessoas. A história dos times já aprovada, com as súmulas, é de todos
 * e vai inteira; a que outra pessoa escreveu chega sem o nome dela.
 */
import 'dotenv/config';
import { copyFile, cp, mkdir, readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import mongoose from 'mongoose';
import { connectDB } from '../db.js';
import { filesOf, modelDir, publishModel, putInDatabase, uploadDir } from '../lib/storage.js';

async function run() {
  const email = process.argv[2]?.trim().toLowerCase();
  const { DESTINO_URI: uri, DESTINO_PASTA: folder } = process.env;
  if (!email || !uri) throw new Error('Uso: DESTINO_URI=... npm run publish-data -- email@da.conta');
  await connectDB();
  const from = mongoose.connection.db!;
  const connection = await mongoose.createConnection(uri).asPromise();
  try {
    const to = connection.db!;
    const user = await from.collection('users').findOne({ email });
    if (!user) throw new Error('Não achei essa conta neste computador.');
    if (await to.collection('users').findOne({ $or: [{ _id: user._id }, { email }] })) throw new Error('Essa conta já existe no destino. Nada foi alterado.');

    const owned = { owner: user._id };
    const shirts = await from.collection('shirts').find(owned).toArray();
    const ids = shirts.map((s) => s._id);
    const posts = await from.collection('posts').find(owned).toArray();
    const comments = await from.collection('comments').find({ author: user._id, $or: [{ shirt: { $in: ids } }, { post: { $in: posts.map((p) => p._id) } }] }).toArray();
    for (const d of [...shirts, ...posts]) {
      d.likedBy = (d.likedBy ?? []).filter((id: unknown) => String(id) === String(user._id));
      d.commentCount = comments.filter((c) => String(c.shirt ?? c.post) === String(d._id)).length;
    }
    const matches = await from.collection('matches').find({ $or: [{ _id: { $in: shirts.flatMap((s) => (s.matches ?? []).map((m: any) => m.match)) } }, { sheet: { $ne: null } }] }).toArray();
    const sponsors = await from.collection('sponsors').find(owned).toArray();
    const wishes = await from.collection('wishes').find(owned).toArray();
    const histories = await from.collection('histories').find({ $or: [{ author: user._id }, { status: 'approved' }] }).toArray();
    const shared = [...histories.map((h) => h.photo), ...matches.map((m) => m.sheet?.photo)].filter((p) => p);
    const images = (await from.collection('images').find({ attached: true, $or: [owned, { url: { $in: shared } }] }).toArray()).map((i) => ({ ...i, owner: user._id }));
    for (const h of histories) if (String(h.author) !== String(user._id)) h.author = null;
    for (const { sheet } of matches) if (sheet && String(sheet.author) !== String(user._id)) sheet.author = null;
    const rooms = await from.collection('rooms').find(owned).toArray();

    // arquivos primeiro e a conta por último: se cair no meio, basta rodar de novo
    const all = images.flatMap((i: any) => filesOf(i.url));
    const names = all.filter((n) => existsSync(path.join(uploadDir(), n)));
    if (names.length < all.length) console.warn(`[dados] ${all.length - names.length} arquivos de foto não estão em ${uploadDir()} e não vão.`);
    if (folder) await mkdir(folder, { recursive: true });
    let done = 0;
    const next = names[Symbol.iterator]();
    await Promise.all(
      Array.from({ length: 6 }, async () => {
        for (const name of next) {
          const source = path.join(uploadDir(), name);
          if (folder) await copyFile(source, path.join(folder, name));
          else await putInDatabase(name, await readFile(source), to);
          if (++done % 100 === 0) console.log(`[dados] ${done}/${names.length} fotos`);
        }
      })
    );
    const models = ids.map(String).filter((id) => existsSync(path.join(modelDir(id), 'shape.json')));
    for (const id of models) {
      if (folder) await cp(modelDir(id), path.join(folder, '3d', id), { recursive: true });
      else await publishModel(id, modelDir(id), to);
    }
    for (const [name, docs] of Object.entries({ matches, images, rooms, sponsors, wishes, histories, posts, comments, shirts, users: [user] }))
      if (docs.length) await to.collection(name).bulkWrite(docs.map((d) => ({ replaceOne: { filter: { _id: d._id }, replacement: d, upsert: true } })));
    console.log(`[dados] Pronto: ${shirts.length} camisas, ${rooms.length} salas, ${names.length} arquivos de foto e ${models.length} modelos 3D.`);
  } finally {
    await connection.close();
  }
}

run()
  .catch((err) => {
    console.error('[dados]', err instanceof Error ? err.message : err);
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());
