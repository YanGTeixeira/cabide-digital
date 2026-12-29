import { Schema, model, Types } from 'mongoose';
import { badRequest } from '../lib/errors.js';
import { removeImage } from '../lib/storage.js';

interface ImageDoc {
  url: string;
  owner: Types.ObjectId;
  attached: boolean; // false enquanto nenhuma camisa/perfil usa a foto
  createdAt: Date;
}

const ImageSchema = new Schema<ImageDoc>(
  {
    url: { type: String, required: true, unique: true },
    owner: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    attached: { type: Boolean, default: false },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);
ImageSchema.index({ attached: 1, createdAt: 1 });

export const Image = model<ImageDoc>('Image', ImageSchema);

/** Garante que toda foto NOVA foi enviada por este usuário (nada de URL externa ou de terceiros). */
export async function assertOwnImages(owner: string, urls: string[]) {
  const unique = [...new Set(urls)];
  if (!unique.length) return;
  const count = await Image.countDocuments({ owner, url: { $in: unique } });
  if (count !== unique.length) throw badRequest('Foto inválida. Envie a imagem novamente.', 'bad_image');
}

/** Limite de fotos por conta (MAX_PHOTOS), pro espaço gratuito dar pra todo mundo. */
export async function assertRoomFor(owner: string) {
  const max = Number(process.env.MAX_PHOTOS) || 0;
  if (max && (await Image.countDocuments({ owner })) >= max) throw badRequest(`Você chegou ao limite de ${max} fotos desta versão de testes.`, 'photo_limit');
}

/** Como `assertOwnImages`, mas a foto não pode estar em uso: quem a apaga depois não leva a de outro lugar junto. */
export async function assertFreshImages(owner: string, urls: string[]) {
  if (urls.length && (await Image.countDocuments({ owner, attached: false, url: { $in: urls } })) !== urls.length)
    throw badRequest('Foto inválida. Envie a imagem novamente.', 'bad_image');
}

export async function attachImages(urls: string[]) {
  if (urls.length) await Image.updateMany({ url: { $in: urls } }, { attached: true });
}

export async function discardImages(urls: string[]) {
  if (!urls.length) return;
  await Image.deleteMany({ url: { $in: urls } });
  await Promise.all(urls.map(removeImage));
}

/** Apaga fotos enviadas em formulários que nunca foram salvos. */
export async function purgeAbandonedImages(olderThanMs = 24 * 3_600_000) {
  const stale = await Image.find({ attached: false, createdAt: { $lt: new Date(Date.now() - olderThanMs) } }).lean();
  await discardImages(stale.map((i) => i.url));
  return stale.length;
}
