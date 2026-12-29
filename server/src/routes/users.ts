import { Router } from 'express';
import { z } from 'zod';
import { User, toPerson, toPublicUser } from '../models/User.js';
import { SUMMARY_PROJECTION, Shirt, toSummary, visibleTo } from '../models/Shirt.js';
import { relationshipBetween } from '../models/Friendship.js';
import { requireAuth } from '../middleware/auth.js';
import { notFound } from '../lib/errors.js';

export const usersRouter = Router();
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
  res.json({ user: toPublicUser(user), relationship: await relationshipBetween(req.userId, user._id.toString()) });
});

usersRouter.get('/:id/shirts', async (req, res) => {
  const shirts = await Shirt.find({ $and: [{ owner: req.params.id }, await visibleTo(req.userId)] }, SUMMARY_PROJECTION)
    .sort({ _id: -1 })
    .lean();
  res.json({ shirts: shirts.map((s) => toSummary(s, req.userId)) });
});
