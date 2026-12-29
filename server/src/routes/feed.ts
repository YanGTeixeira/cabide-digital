import { Router } from 'express';
import type { QueryFilter } from 'mongoose';
import { z } from 'zod';
import { SUMMARY_PROJECTION, Shirt, toSummary, visibleTo, type ShirtDoc } from '../models/Shirt.js';
import { friendIdsOf } from '../models/Friendship.js';
import { toPerson } from '../models/User.js';
import { requireAuth } from '../middleware/auth.js';

export const feedRouter = Router();
feedRouter.use(requireAuth);

const PAGE_SIZE = 10;
const FeedQuery = z.object({
  cursor: z.string().regex(/^[0-9a-f]{24}$/i, 'Cursor inválido.').optional(),
  filter: z.enum(['all', 'friends', 'venda', 'troca']).default('all'),
});

/**
 * Camisas mais recentes de todo mundo, respeitando a visibilidade. O cursor é
 * o _id da última camisa: é único, então posts criados no mesmo instante
 * nunca se perdem nem se repetem entre páginas.
 */
feedRouter.get('/', async (req, res) => {
  const { cursor, filter } = FeedQuery.parse(req.query);
  const conditions: QueryFilter<ShirtDoc>[] = [await visibleTo(req.userId)];
  if (cursor) conditions.push({ _id: { $lt: cursor } });
  if (filter === 'friends') conditions.push({ owner: { $in: await friendIdsOf(req.userId) } });
  if (filter === 'venda' || filter === 'troca') conditions.push({ status: filter });

  // busca um a mais pra saber se existe próxima página
  const rows = await Shirt.find({ $and: conditions }, SUMMARY_PROJECTION)
    .sort({ _id: -1 })
    .limit(PAGE_SIZE + 1)
    .populate('owner', 'name avatar')
    .lean();
  const page = rows.slice(0, PAGE_SIZE);
  res.json({
    posts: page.map((s) => ({ ...toSummary(s, req.userId), image: s.front, owner: toPerson(s.owner) })),
    nextCursor: rows.length > PAGE_SIZE ? page[page.length - 1]._id.toString() : null,
  });
});
