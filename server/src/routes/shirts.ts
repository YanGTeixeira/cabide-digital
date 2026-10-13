import { Router } from 'express';
import { Shirt } from '../models/Shirt.js';
import { requireAuth, type AuthedRequest } from '../middleware/auth.js';

export const shirtsRouter = Router();
shirtsRouter.use(requireAuth);

const EDITABLE_FIELDS = [
  'name', 'year', 'team', 'size', 'type', 'condition', 'tags',
  'details', 'status', 'price', 'front', 'back', 'gallery', 'color',
] as const;

function pickEditable(body: Record<string, unknown>) {
  const out: Record<string, unknown> = {};
  for (const key of EDITABLE_FIELDS) {
    if (body[key] !== undefined) out[key] = body[key];
  }
  if (body.model !== undefined) out.garmentModel = body.model; // 'model' é o nome usado pela API/cliente
  return out;
}

function serialize(shirt: any, viewerId?: string) {
  return {
    id: shirt._id.toString(),
    name: shirt.name,
    year: shirt.year,
    team: shirt.team,
    size: shirt.size,
    type: shirt.type,
    model: shirt.garmentModel,
    condition: shirt.condition,
    tags: shirt.tags,
    details: shirt.details,
    status: shirt.status,
    price: shirt.price,
    front: shirt.front,
    back: shirt.back,
    gallery: shirt.gallery,
    color: shirt.color,
    favorite: shirt.favorite,
    likeCount: shirt.likedBy?.length || 0,
    likedByMe: viewerId ? shirt.likedBy?.some((id: any) => id.toString() === viewerId) : false,
    commentCount: shirt.commentCount || 0,
    createdAt: shirt.createdAt?.getTime?.() ?? shirt.createdAt,
  };
}

shirtsRouter.get('/', async (req: AuthedRequest, res) => {
  const shirts = await Shirt.find({ owner: req.userId }).sort({ createdAt: -1 });
  res.json({ shirts: shirts.map((s) => serialize(s, req.userId)) });
});

shirtsRouter.post('/', async (req: AuthedRequest, res) => {
  if (!req.body?.name?.trim()) {
    res.status(400).json({ error: 'Nome da camisa é obrigatório.' });
    return;
  }
  if (!req.body?.front) {
    res.status(400).json({ error: 'A foto da frente é obrigatória.' });
    return;
  }
  const shirt = await Shirt.create({ ...pickEditable(req.body), owner: req.userId });
  res.status(201).json({ shirt: serialize(shirt, req.userId) });
});

shirtsRouter.put('/:id', async (req: AuthedRequest, res) => {
  const shirt = await Shirt.findOne({ _id: req.params.id, owner: req.userId });
  if (!shirt) {
    res.status(404).json({ error: 'Camisa não encontrada.' });
    return;
  }
  Object.assign(shirt, pickEditable(req.body));
  await shirt.save();
  res.json({ shirt: serialize(shirt, req.userId) });
});

shirtsRouter.delete('/:id', async (req: AuthedRequest, res) => {
  const result = await Shirt.deleteOne({ _id: req.params.id, owner: req.userId });
  if (result.deletedCount === 0) {
    res.status(404).json({ error: 'Camisa não encontrada.' });
    return;
  }
  res.status(204).end();
});

/** Favorito pessoal (conta pra XP/nível do dono) — diferente da curtida social do feed. */
shirtsRouter.post('/:id/favorite', async (req: AuthedRequest, res) => {
  const shirt = await Shirt.findOne({ _id: req.params.id, owner: req.userId });
  if (!shirt) {
    res.status(404).json({ error: 'Camisa não encontrada.' });
    return;
  }
  shirt.favorite = !shirt.favorite;
  await shirt.save();
  res.json({ shirt: serialize(shirt, req.userId) });
});
