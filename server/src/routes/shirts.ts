import { Router } from 'express';
import { z } from 'zod';
import { SHIRT_STATUS, SHIRT_VISIBILITY, SUMMARY_PROJECTION, Shirt, photosOf, shirtImages, toDetail, toSummary, visibleTo } from '../models/Shirt.js';
import { Comment } from '../models/Comment.js';
import { assertOwnImages, attachImages, discardImages } from '../models/Image.js';
import { toPerson } from '../models/User.js';
import { requireAuth } from '../middleware/auth.js';
import { badRequest, notFound } from '../lib/errors.js';
import { canAdjustNeck, forgetSide, model3dEnabled, queueModel3d, readNeck, removeModel3d, saveNeck } from '../lib/model3d.js';

export const shirtsRouter = Router();
shirtsRouter.use(requireAuth);

const text = (max: number) => z.string().trim().max(max, `Use no máximo ${max} caracteres.`);
const image = z.string().max(200);

const ShirtFields = z.object({
  name: z.string('Informe o nome da camisa.').trim().min(1, 'Informe o nome da camisa.').max(120, 'Nome longo demais.'),
  year: z.number().int('Ano inválido.').min(1860, 'Ano inválido.').max(2100, 'Ano inválido.').nullable(),
  team: text(80),
  size: text(20),
  type: text(40),
  model: text(40),
  condition: text(80),
  tags: text(300),
  details: text(3000),
  status: z.enum(SHIRT_STATUS),
  visibility: z.enum(SHIRT_VISIBILITY),
  price: z.number().min(0, 'Preço inválido.').max(10_000_000, 'Preço inválido.').nullable(),
  front: z.string('A foto da frente é obrigatória.').min(1, 'A foto da frente é obrigatória.').max(200),
  back: image.nullable(),
  gallery: z.array(image).max(10, 'São no máximo 10 fotos de detalhe.'),
  color: z.string().regex(/^#[0-9a-f]{6}$/i).nullable(),
});
const CreateBody = ShirtFields.partial().required({ name: true, front: true });
const UpdateBody = ShirtFields.partial();

/** Na API o campo é `model`; no Mongoose esse nome é reservado. */
function toColumns({ model, ...rest }: z.infer<typeof UpdateBody>) {
  return model === undefined ? rest : { ...rest, garmentModel: model };
}

shirtsRouter.get('/', async (req, res) => {
  const shirts = await Shirt.find({ owner: req.userId }, SUMMARY_PROJECTION).sort({ _id: -1 }).lean();
  res.json({ shirts: shirts.map((s) => toSummary(s, req.userId)) });
});

shirtsRouter.post('/', async (req, res) => {
  const data = toColumns(CreateBody.parse(req.body));
  const images = shirtImages({ front: data.front!, back: data.back ?? null, gallery: data.gallery ?? [] });
  await assertOwnImages(req.userId, images);
  const shirt = await Shirt.create({ ...data, owner: req.userId });
  await attachImages(images);
  queueModel3d(photosOf(shirt));
  res.status(201).json({ shirt: toDetail(shirt, req.userId) });
});

/** Detalhe de qualquer camisa que o usuário possa ver — dele ou de outra pessoa. */
shirtsRouter.get('/:id', async (req, res) => {
  const shirt = await Shirt.findOne({ _id: req.params.id, ...(await visibleTo(req.userId)) })
    .populate('owner', 'name avatar')
    .lean();
  if (!shirt) throw notFound('Camisa não encontrada.');
  res.json({ shirt: toDetail(shirt, req.userId), owner: toPerson(shirt.owner) });
});

shirtsRouter.put('/:id', async (req, res) => {
  const data = toColumns(UpdateBody.parse(req.body));
  const shirt = await Shirt.findOne({ _id: req.params.id, owner: req.userId });
  if (!shirt) throw notFound('Camisa não encontrada.');

  const before = shirtImages(shirt);
  const old = photosOf(shirt);
  shirt.set(data);
  const after = shirtImages(shirt);
  const added = after.filter((u) => !before.includes(u));
  await assertOwnImages(req.userId, added);
  await shirt.save();
  await attachImages(added);
  await discardImages(before.filter((u) => !after.includes(u)));
  if (model3dEnabled()) {
    if (old.front !== shirt.front) await forgetSide(shirt.id, 'f');
    if (old.back !== shirt.back) await forgetSide(shirt.id, 'b');
    if (before.join() !== after.join()) queueModel3d(photosOf(shirt));
  }
  res.json({ shirt: toDetail(shirt, req.userId) });
});

shirtsRouter.delete('/:id', async (req, res) => {
  const shirt = await Shirt.findOneAndDelete({ _id: req.params.id, owner: req.userId });
  if (!shirt) throw notFound('Camisa não encontrada.');
  await Promise.all([Comment.deleteMany({ shirt: shirt._id }), discardImages(shirtImages(shirt)), removeModel3d(shirt.id)]);
  res.status(204).end();
});

/** Pede para gerar o 3D de novo (por exemplo, depois de uma falha). */
shirtsRouter.post('/:id/model3d', async (req, res) => {
  const shirt = await Shirt.findOne({ _id: req.params.id, owner: req.userId });
  if (!shirt) throw notFound('Camisa não encontrada.');
  if (!model3dEnabled()) throw badRequest('A geração do 3D está desligada neste servidor.', 'model3d_off');
  queueModel3d(photosOf(shirt));
  res.status(202).json({ shirt: toDetail(shirt, req.userId) });
});

shirtsRouter.get('/:id/model3d/neck', async (req, res) => {
  const shirt = await Shirt.findOne({ _id: req.params.id, owner: req.userId });
  if (!shirt || !canAdjustNeck(shirt.id)) throw notFound('Esta camisa não tem gola para ajustar.');
  res.json({ sides: readNeck(shirt.id) });
});

const NeckPath = z.array(z.tuple([z.number().min(-200).max(3000), z.number().min(-200).max(3000)])).min(5).max(30);
const NeckBody = z.object({ f: NeckPath, b: NeckPath }).partial();

shirtsRouter.put('/:id/model3d/neck', async (req, res) => {
  const necks = NeckBody.parse(req.body);
  const shirt = await Shirt.findOne({ _id: req.params.id, owner: req.userId });
  if (!shirt || !canAdjustNeck(shirt.id)) throw notFound('Esta camisa não tem gola para ajustar.');
  await saveNeck(photosOf(shirt), necks);
  res.status(202).json({ shirt: toDetail(shirt, req.userId) });
});

const FavoriteBody = z.object({ favorite: z.boolean() });

shirtsRouter.put('/:id/favorite', async (req, res) => {
  const { favorite } = FavoriteBody.parse(req.body);
  const shirt = await Shirt.findOneAndUpdate({ _id: req.params.id, owner: req.userId }, { favorite }, { returnDocument: 'after' });
  if (!shirt) throw notFound('Camisa não encontrada.');
  res.json({ favorite: shirt.favorite });
});

const LikeBody = z.object({ liked: z.boolean() });

/** Recebe o estado desejado, não "alterna": repetir a chamada não desfaz a curtida. */
shirtsRouter.put('/:id/like', async (req, res) => {
  const { liked } = LikeBody.parse(req.body);
  const shirt = await Shirt.findOneAndUpdate(
    { _id: req.params.id, ...(await visibleTo(req.userId)) },
    liked ? { $addToSet: { likedBy: req.userId } } : { $pull: { likedBy: req.userId } },
    { returnDocument: 'after' }
  );
  if (!shirt) throw notFound('Camisa não encontrada.');
  res.json({ likeCount: shirt.likedBy.length, likedByMe: liked });
});
