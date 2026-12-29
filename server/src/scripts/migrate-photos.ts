/**
 * Converte dados do formato antigo: fotos em base64 dentro do banco viram arquivos,
 * e preços em texto viram número. Uso: npm run migrate
 * Pode rodar mais de uma vez: o que já foi convertido é ignorado.
 * Antes de alterar, salva os documentos originais em backups/.
 */
import 'dotenv/config';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import mongoose, { type Types } from 'mongoose';
import { connectDB } from '../db.js';
import { storeImage } from '../lib/storage.js';
import { Image } from '../models/Image.js';
import { Shirt } from '../models/Shirt.js';
import { User } from '../models/User.js';

const isInline = (value: unknown): value is string => typeof value === 'string' && value.startsWith('data:image/');

async function convert<T>(value: T, owner: Types.ObjectId): Promise<T | string> {
  if (!isInline(value)) return value;
  const { url } = await storeImage(Buffer.from(value.slice(value.indexOf(',') + 1), 'base64'));
  await Image.create({ url, owner, attached: true });
  return url;
}

function parsePrice(value: string): number | null {
  const n = Number(value.trim().replace(',', '.'));
  return value.trim() && Number.isFinite(n) && n >= 0 ? n : null;
}

async function migrate() {
  await connectDB();
  // acesso direto às coleções: o Mongoose converteria os valores antigos ao ler
  const shirts = await Shirt.collection
    .find({ $or: [{ front: /^data:/ }, { back: /^data:/ }, { gallery: /^data:/ }, { price: { $type: 'string' } }] })
    .toArray();
  const users = await User.collection.find({ avatar: /^data:/ }).toArray();
  if (!shirts.length && !users.length) {
    console.log('[migrate] Nada para converter.');
    return;
  }

  const file = path.resolve('backups', `antes-da-migracao-${Date.now()}.json`);
  await mkdir(path.dirname(file), { recursive: true });
  const { EJSON } = mongoose.mongo.BSON;
  // sem dados de login: só o que a migração altera
  await writeFile(file, EJSON.stringify({ shirts, users: users.map(({ _id, avatar }) => ({ _id, avatar })) }), { mode: 0o600 });
  console.log(`[migrate] Backup salvo em ${file}`);

  let failed = 0;
  for (const s of shirts) {
    try {
      const gallery: string[] = [];
      for (const photo of s.gallery ?? []) gallery.push(await convert(photo, s.owner));
      const $set = {
        front: await convert(s.front ?? null, s.owner),
        back: await convert(s.back ?? null, s.owner),
        gallery,
        price: typeof s.price === 'string' ? parsePrice(s.price) : (s.price ?? null),
      };
      await Shirt.collection.updateOne({ _id: s._id }, { $set });
      console.log(`[migrate] ok: ${s.name}`);
    } catch (err) {
      failed++;
      console.error(`[migrate] "${s.name}" não foi convertida e continua como estava:`, (err as Error).message);
    }
  }
  for (const u of users) {
    try {
      await User.collection.updateOne({ _id: u._id }, { $set: { avatar: await convert(u.avatar, u._id as Types.ObjectId) } });
    } catch (err) {
      failed++;
      console.error('[migrate] Uma foto de perfil não foi convertida:', (err as Error).message);
    }
  }
  console.log(`[migrate] ${shirts.length} camisas e ${users.length} perfis verificados, ${failed} falhas.`);
  if (failed) process.exitCode = 1;
}

migrate()
  .catch((err) => {
    console.error('[migrate] Falhou:', err.message);
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());
