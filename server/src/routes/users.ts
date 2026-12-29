import { Router } from 'express';
import { z } from 'zod';
import { User, toPerson, toPublicUser } from '../models/User.js';
import { SUMMARY_PROJECTION, Shirt, toSummary, visibleTo } from '../models/Shirt.js';
import { relationshipFor } from '../models/Friendship.js';
import { roomsOf } from './rooms.js';
import { sponsorOf, sponsorsOf } from './sponsors.js';
import { wishesOf } from './wishes.js';
import { reputationOf } from '../lib/deals.js';
import { allowGuest, requireAuth } from '../middleware/auth.js';
import { notFound } from '../lib/errors.js';

export const usersRouter = Router();
/** A lista pública abre sem login: é o link que a pessoa manda para quem pode ter a camisa. */
usersRouter.get('/:id/wishes', allowGuest, async (req, res) => {
  res.json(await wishesOf(String(req.params.id), req));
});

usersRouter.use(requireAuth);

const SearchQuery = z.object({ q: z.string().trim().max(80).default('') });

/** Busca por nome, pra encontrar amigos. */
usersRouter.get('/', async (req, res) => {
  const { q } = SearchQuery.parse(req.query);
  if (q.length < 2) {
    res.json({ users: [] });
    return;
  }
  const pattern = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const users = await User.find({ _id: { $ne: req.userId }, name: { $regex: pattern, $options: 'i' } }, 'name avatar')
    .limit(20)
    .lean();
  res.json({ users: users.map(toPerson) });
});

usersRouter.get('/:id', async (req, res) => {
  const user = await User.findById(req.params.id).lean();
  if (!user) throw notFound('Usuário não encontrado.');
  res.json({ user: toPublicUser(user), relationship: await relationshipFor(req, user._id.toString()), reputation: await reputationOf(user._id.toString()) });
});

usersRouter.get('/:id/shirts', async (req, res) => {
  const shirts = await Shirt.find({ $and: [{ owner: req.params.id }, await visibleTo(req)] }, SUMMARY_PROJECTION)
    .sort({ _id: -1 })
    .lean();
  res.json({ shirts: shirts.map((s) => toSummary(s, req.viewerId)) });
});

usersRouter.get('/:id/rooms', async (req, res) => {
  res.json({ rooms: await roomsOf(req.params.id, req) });
});

usersRouter.get('/:id/sponsors', async (req, res) => {
  res.json({ sponsors: await sponsorsOf(req.params.id, req) });
});

usersRouter.get('/:id/sponsors/:slug', async (req, res) => {
  res.json(await sponsorOf(req.params.id, req.params.slug, req));
});
