import { Router } from 'express';
import { z } from 'zod';
import {
  MATCH_RELATION, POINT_KIND, SHIRT_EDITION, SHIRT_RARITY, SHIRT_STATUS, SHIRT_VISIBILITY, SUMMARY_PROJECTION, Shirt,
  allImages, photosOf, toDetail, toSummary, visibleTo, type ShirtDoc,
} from '../models/Shirt.js';
import { Match } from '../models/Match.js';
import { relationshipFor } from '../models/Friendship.js';
import { Room, roomPhotos } from '../models/Room.js';
import { Notice } from '../models/Notice.js';
import { Comment } from '../models/Comment.js';
import { assertOwnImages, attachImages, discardImages } from '../models/Image.js';
import { toPerson } from '../models/User.js';
import { allowGuest, requireAuth } from '../middleware/auth.js';
import { badRequest, notFound } from '../lib/errors.js';
import { optionalDate, text } from '../lib/text.js';
import { tellLike, tellShirtSaved } from '../lib/notices.js';
import { canAdjustNeck, model3dEnabled, photosChanged, queueModel3d, readNeck, removeModel3d, saveNeck } from '../lib/model3d.js';

export const shirtsRouter = Router();

const image = z.string().max(200);
const money = z.number().min(0, 'Valor inválido.').max(10_000_000, 'Valor inválido.').nullable();
const visibility = z.enum(SHIRT_VISIBILITY);

const coord = z.number().min(-2000).max(2000);
const spot = z.object({ side: z.enum(['front', 'back']), x: coord, y: coord });
const ink = z.object({
  strokes: z
    .array(z.array(z.tuple([coord, coord, z.number().min(0).max(600_000)])).min(1))
    .min(1)
    .max(80)
    .refine((all) => all.reduce((n, s) => n + s.length, 0) <= 4000, 'Assinatura longa demais. Trace com menos detalhes.'),
  width: z.number().min(0.5).max(12),
});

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
  visibility,
  price: money,
  front: z.string('A foto da frente é obrigatória.').min(1, 'A foto da frente é obrigatória.').max(200),
  back: image.nullable(),
  gallery: z.array(image).max(10, 'São no máximo 10 fotos de detalhe.'),
  color: z.string().regex(/^#[0-9a-f]{6}$/i).nullable(),
  edition: z.enum(SHIRT_EDITION),
  rarity: z.enum(SHIRT_RARITY),
  grade: z.number().int('A conservação vai de 1 a 10.').min(1, 'A conservação vai de 1 a 10.').max(10, 'A conservação vai de 1 a 10.').nullable(),
  maker: text(60),
  sponsors: text(200),
  player: text(80),
  number: text(4),
  autographs: z
    .array(
      z.object({
        signer: text(80).min(1, 'Informe quem assinou.'),
        date: optionalDate.default(''),
        place: text(120).default(''),
        notes: text(1000).default(''),
        photo: image.nullable().default(null),
        certificate: image.nullable().default(null),
        spot: spot.nullable().default(null),
        ink: ink.nullable().default(null),
      })
    )
    .max(40, 'São no máximo 40 assinaturas.'),
  points: z
    .array(z.object({ kind: z.enum(POINT_KIND), title: text(80).min(1, 'Dê um nome ao ponto.'), text: text(1000).default(''), photo: image.nullable().default(null), spot }))
    .max(40, 'São no máximo 40 pontos.'),
  matches: z
    .array(z.object({ match: z.string().regex(/^[0-9a-f]{24}$/i, 'Jogo inválido.'), relation: z.enum(MATCH_RELATION), notes: text(1000).default('') }))
    .max(40, 'São no máximo 40 jogos.')
    .refine((list) => new Set(list.map((m) => m.match)).size === list.length, 'O mesmo jogo aparece duas vezes.'),
  provenance: z.object({ from: text(120), how: text(60), date: optionalDate, notes: text(1000) }),
  paid: money,
  worth: money,
  receipts: z.array(image).max(5, 'São no máximo 5 recibos.'),
  privacy: z.object({ provenance: visibility, value: visibility, certificates: visibility }),
  shareable: z.boolean(),
});
const CreateBody = ShirtFields.partial().required({ name: true, front: true });
const UpdateBody = ShirtFields.partial();

/** Detalhe de qualquer camisa que quem pede possa ver. As públicas abrem sem login: é o destino dos links e QR Codes. */
shirtsRouter.get('/:id', allowGuest, async (req, res) => {
  const shirt = await Shirt.findOne({ _id: req.params.id, ...(await visibleTo(req)) })
    .populate('owner', 'name avatar')
    .populate('matches.match')
    .lean();
  if (!shirt) throw notFound('Camisa não encontrada.');
  const owner = toPerson(shirt.owner);
  const friend = (await relationshipFor(req, owner.id)) === 'friends';
  res.json({ shirt: toDetail(shirt, req.viewerId, friend), owner });
});

// daqui pra baixo, só com login
shirtsRouter.use(requireAuth);

/** Na API o campo é `model`; no Mongoose esse nome é reservado. */
function toColumns({ model, ...rest }: z.infer<typeof UpdateBody>) {
  return model === undefined ? rest : { ...rest, garmentModel: model };
}

async function assertMatches(links: { match: string }[] | undefined) {
  if (links?.length && (await Match.countDocuments({ _id: { $in: links.map((m) => m.match) } })) !== links.length)
    throw badRequest('Esse jogo não existe mais. Escolha outro.');
}

/** Resposta pro dono, com os jogos ligados. */
async function ownDetail(shirt: { _id: unknown }, userId: string) {
  return toDetail((await Shirt.findById(shirt._id).populate('matches.match').lean()) as ShirtDoc, userId);
}

shirtsRouter.get('/', async (req, res) => {
  const shirts = await Shirt.find({ owner: req.userId }, SUMMARY_PROJECTION).sort({ _id: -1 }).lean();
  res.json({ shirts: shirts.map((s) => toSummary(s, req.userId)) });
});

shirtsRouter.post('/', async (req, res) => {
  if ((await Shirt.countDocuments({ owner: req.userId })) >= 1000) throw badRequest('São no máximo 1000 camisas por conta.');
  const data = toColumns(CreateBody.parse(req.body));
  const images = allImages({ front: data.front!, back: data.back ?? null, gallery: data.gallery ?? [], autographs: data.autographs ?? [], points: data.points ?? [], receipts: data.receipts ?? [] });
  await assertMatches(data.matches);
  await assertOwnImages(req.userId, images);
  const shirt = await Shirt.create({ ...data, owner: req.userId });
  await attachImages(images);
  queueModel3d(photosOf(shirt));
  await tellShirtSaved(shirt);
  res.status(201).json({ shirt: await ownDetail(shirt, req.userId) });
});

/** Libera ou esconde a imagem para stories em todas as camisas de uma vez. */
shirtsRouter.put('/shareable', async (req, res) => {
  const { shareable } = ShirtFields.pick({ shareable: true }).parse(req.body);
  await Shirt.updateMany({ owner: req.userId }, { shareable });
  res.json({ shareable });
});

shirtsRouter.put('/:id', async (req, res) => {
  const data = toColumns(UpdateBody.parse(req.body));
  const shirt = await Shirt.findOne({ _id: req.params.id, owner: req.userId });
  if (!shirt) throw notFound('Camisa não encontrada.');

  await assertMatches(data.matches);
  const before = allImages(shirt);
  const old = photosOf(shirt);
  shirt.set(data);
  const after = allImages(shirt);
  const added = after.filter((u) => !before.includes(u));
  await assertOwnImages(req.userId, added);
  // foto nova, molde novo: o traço da assinatura não cai mais em cima da tinta
  for (const [side, changed] of [['front', old.front !== shirt.front], ['back', old.back !== shirt.back]] as const)
    if (changed) for (const a of shirt.autographs) if (a.spot?.side === side) a.ink = null;
  const news = ['team', 'year', 'type', 'visibility'].some((field) => shirt.isModified(field));
  await shirt.save();
  if (news) await tellShirtSaved(shirt);
  await attachImages(added);
  await discardImages(before.filter((u) => !after.includes(u)));
  await photosChanged(old, photosOf(shirt));
  res.json({ shirt: await ownDetail(shirt, req.userId) });
});

shirtsRouter.delete('/:id', async (req, res) => {
  const shirt = await Shirt.findOneAndDelete({ _id: req.params.id, owner: req.userId, deal: null });
  if (!shirt) {
    if (await Shirt.exists({ _id: req.params.id, owner: req.userId })) throw badRequest('Esta camisa está reservada numa negociação. Termine ou cancele a negociação antes.', 'shirt_reserved');
    throw notFound('Camisa não encontrada.');
  }
  const hung = (await Room.find({ 'items.shirt': shirt._id }, 'items').lean()).flatMap((r) => r.items.filter((i) => i.shirt.equals(shirt._id)));
  await Promise.all([
    Comment.deleteMany({ shirt: shirt._id }),
    Notice.deleteMany({ shirt: shirt._id }),
    Room.updateMany({ 'items.shirt': shirt._id }, { $pull: { items: { shirt: shirt._id } } }),
    discardImages([...allImages(shirt), ...roomPhotos(hung)]),
    removeModel3d(shirt.id),
  ]);
  res.status(204).end();
});

/** Pede para gerar o 3D de novo (por exemplo, depois de uma falha). */
shirtsRouter.post('/:id/model3d', async (req, res) => {
  const shirt = await Shirt.findOne({ _id: req.params.id, owner: req.userId });
  if (!shirt) throw notFound('Camisa não encontrada.');
  if (!model3dEnabled()) throw badRequest('A geração do 3D está desligada neste servidor.', 'model3d_off');
  queueModel3d(photosOf(shirt));
  res.status(202).json({ shirt: await ownDetail(shirt, req.userId) });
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
  res.status(202).json({ shirt: await ownDetail(shirt, req.userId) });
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
    { _id: req.params.id, ...(await visibleTo(req)) },
    liked ? { $addToSet: { likedBy: req.userId } } : { $pull: { likedBy: req.userId } },
    { returnDocument: 'after' }
  );
  if (!shirt) throw notFound('Camisa não encontrada.');
  if (liked) await tellLike(req.userId, { shirt });
  res.json({ likeCount: shirt.likedBy.length, likedByMe: liked });
});
