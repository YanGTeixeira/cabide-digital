import { Router, type Request } from 'express';
import { z } from 'zod';
import { isBlocked } from '../models/Block.js';
import { relationshipFor } from '../models/Friendship.js';
import { assertFreshImages, attachImages, discardImages } from '../models/Image.js';
import { SHIRT_VISIBILITY } from '../models/Shirt.js';
import { User, toPerson } from '../models/User.js';
import { Notice } from '../models/Notice.js';
import { Wish, type WishDoc } from '../models/Wish.js';
import { requireAuth } from '../middleware/auth.js';
import { badRequest, notFound } from '../lib/errors.js';
import { tellWishSaved, whoHas } from '../lib/notices.js';
import { thumbUrl } from '../lib/storage.js';
import { text } from '../lib/text.js';

const MAX = 200;
export const toWish = (w: WishDoc, isMine: boolean) => ({
  id: w._id.toString(),
  team: w.team,
  year: w.year,
  type: w.type,
  size: w.size,
  note: w.note,
  priority: w.priority,
  photo: w.photo,
  thumb: thumbUrl(w.photo),
  // quem vende não pode saber até quanto a pessoa paga
  maxPrice: isMine ? w.maxPrice : null,
});

/** A lista de alguém. Fechada para quem olha, vem vazia: nem conta que existe. Sem login, nem o nome da pessoa. */
export async function wishesOf(owner: string, req: Request) {
  const user = await User.findById(owner, 'name avatar wishVisibility').lean();
  if (!user || (await isBlocked(req.userId, owner))) throw notFound('Usuário não encontrado.');
  const isMine = !!req.viewerId && req.viewerId === owner;
  const visibility = user.wishVisibility ?? 'public';
  const open = isMine || visibility === 'public' || (visibility === 'friends' && !!req.userId && (await relationshipFor(req, owner)) === 'friends');
  if (!open && !req.userId) throw notFound('Lista não encontrada.');
  const wishes = open ? await Wish.find({ owner }).sort({ priority: -1, year: 1, _id: 1 }).lean() : [];
  return { owner: toPerson(user), wishes: wishes.map((w) => toWish(w, isMine)), visibility: isMine ? visibility : null };
}

export const wishesRouter = Router();
wishesRouter.use(requireAuth);

const Fields = z.object({
  team: text(80).min(1, 'Informe o time.'),
  year: z.number().int().min(1860, 'Ano inválido.').max(2100, 'Ano inválido.').nullable(),
  type: text(40).min(1),
  size: text(20),
  note: text(500),
  priority: z.number().int().min(1).max(3),
  maxPrice: z.number().min(0, 'Valor inválido.').max(10_000_000, 'Valor inválido.').nullable(),
  photo: z.string().max(200).nullable(),
});
const CreateBody = Fields.partial().required({ team: true, type: true });

/** Só para a própria pessoa: quem tem o que ela procura. */
wishesRouter.get('/matches', async (req, res) => {
  res.json({ matches: await whoHas(req.userId) });
});

wishesRouter.put('/visibility', async (req, res) => {
  const { visibility } = z.object({ visibility: z.enum(SHIRT_VISIBILITY) }).parse(req.body);
  await User.updateOne({ _id: req.userId }, { wishVisibility: visibility });
  res.json({ visibility });
});

wishesRouter.post('/', async (req, res) => {
  const data = CreateBody.parse(req.body);
  if ((await Wish.countDocuments({ owner: req.userId })) >= MAX) throw badRequest(`São no máximo ${MAX} camisas na lista.`);
  const photos = data.photo ? [data.photo] : [];
  await assertFreshImages(req.userId, photos);
  const wish = await Wish.create({ ...data, owner: req.userId });
  await attachImages(photos);
  await tellWishSaved(wish);
  res.status(201).json({ wish: toWish(wish, true) });
});

wishesRouter.put('/:id', async (req, res) => {
  const data = Fields.partial().parse(req.body);
  const wish = await Wish.findOne({ _id: req.params.id, owner: req.userId });
  if (!wish) throw notFound('Essa camisa não está mais na lista.');
  const before = wish.photo;
  const changed = data.photo !== undefined && data.photo !== before;
  const added = changed && data.photo ? [data.photo] : [];
  await assertFreshImages(req.userId, added);
  wish.set(data);
  const news = ['team', 'year', 'type'].some((field) => wish.isModified(field));
  await wish.save();
  if (news) await tellWishSaved(wish);
  await attachImages(added);
  if (changed && before) await discardImages([before]);
  res.json({ wish: toWish(wish, true) });
});

wishesRouter.delete('/:id', async (req, res) => {
  const wish = await Wish.findOneAndDelete({ _id: req.params.id, owner: req.userId });
  if (!wish) throw notFound('Essa camisa não está mais na lista.');
  await Notice.deleteMany({ wish: wish._id });
  if (wish.photo) await discardImages([wish.photo]);
  res.status(204).end();
});
