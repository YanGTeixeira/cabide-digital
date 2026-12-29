import { Router, type Request } from 'express';
import { Types } from 'mongoose';
import { z } from 'zod';
import { SUMMARY_PROJECTION, Shirt, toSummary, visibleTo } from '../models/Shirt.js';
import { blockedIdsOf } from '../models/Block.js';
import { friendIdsOf } from '../models/Friendship.js';
import { Post } from '../models/Post.js';
import { Room } from '../models/Room.js';
import { User, toPerson } from '../models/User.js';
import { Wish } from '../models/Wish.js';
import { requireAuth } from '../middleware/auth.js';
import { toPosts } from '../lib/posts.js';
import { toCards } from './rooms.js';
import { toWish } from './wishes.js';

export const feedRouter = Router();
feedRouter.use(requireAuth);

const PAGE_SIZE = 20;
const FeedQuery = z.object({
  cursor: z.string().regex(/^[0-9a-f]{24}$/i, 'Cursor inválido.').optional(),
  filter: z.enum(['all', 'friends', 'venda', 'troca', 'wishes']).default('all'),
});

/** De quem a lista de procuradas está fechada para quem olha, também por bloqueio. */
async function closedLists(req: Request, friends: Types.ObjectId[]) {
  const open = req.viewAs === 'friends' ? [...friends, new Types.ObjectId(req.userId)] : friends;
  const closed = await User.find({ $or: [{ wishVisibility: 'private' }, { wishVisibility: 'friends', _id: { $nin: open } }] }, '_id').lean();
  return [...closed.map((u) => u._id).filter((id) => String(id) !== req.viewerId), ...(await blockedIdsOf(req.userId))];
}

/**
 * O que a comunidade fez, do mais novo para o mais antigo: camisas, salas, procuradas e
 * publicações. As coleções se juntam pelo _id, que também é o cursor: é único e começa pela
 * data, então nada se perde nem se repete entre páginas.
 */
feedRouter.get('/', async (req, res) => {
  const { cursor, filter } = FeedQuery.parse(req.query);
  const [visible, friends] = await Promise.all([visibleTo(req), friendIdsOf(req.userId)]);
  const base = [...(cursor ? [{ _id: { $lt: cursor } }] : []), ...(filter === 'friends' ? [{ owner: { $in: friends } }] : [])];
  const where = (...more: object[]) => ({ $and: [{}, ...base, ...more] }) as Record<string, unknown>;
  const mixed = filter === 'all' || filter === 'friends';
  const newest = { sort: { _id: -1 as const }, limit: PAGE_SIZE + 1, populate: { path: 'owner', select: 'name avatar' } };

  const [shirts, rooms, posts, wishes] = await Promise.all([
    filter === 'wishes' ? [] : Shirt.find(where(visible, ...(mixed ? [] : [{ status: filter }])), SUMMARY_PROJECTION, newest).lean(),
    mixed ? Room.find(where(visible, { 'items.0': { $exists: true } }), null, newest).lean() : [],
    mixed ? Post.find(where(visible), null, newest).lean() : [],
    mixed || filter === 'wishes' ? Wish.find(where({ owner: { $nin: await closedLists(req, friends) } }), null, newest).lean() : [],
  ]);
  // um a mais em cada coleção: se sobrar, existe próxima página
  const ids = [...shirts, ...rooms, ...posts, ...wishes].map((d) => d._id.toString()).sort().reverse();
  const page = new Set(ids.slice(0, PAGE_SIZE));
  const onPage = <T extends { _id: unknown; owner: unknown }>(list: T[]) => list.filter((d) => page.has(String(d._id)) && d.owner);

  const [cards, written] = await Promise.all([toCards(onPage(rooms), req), toPosts(onPage(posts), req)]);
  const owners = new Map(rooms.map((r) => [r._id.toString(), r]));
  const common = (d: { _id: { getTimestamp(): Date }; owner: unknown }) => {
    const owner = toPerson(d.owner);
    return { owner, isMine: !!req.viewerId && owner.id === req.viewerId, createdAt: d._id.getTimestamp().getTime() };
  };
  const items = [
    ...onPage(shirts).map((s) => ({ kind: 'shirt' as const, ...toSummary(s, req.viewerId), image: s.front, owner: toPerson(s.owner) })),
    // sala sem nenhuma camisa que a visita possa ver não aparece
    ...cards.filter((c) => c.count).map((c) => ({ kind: 'room' as const, ...c, ...common(owners.get(c.id)!) })),
    ...written.map((p) => ({ kind: 'post' as const, ...p })),
    ...onPage(wishes).map((w) => ({ kind: 'wish' as const, ...toWish(w, false), ...common(w) })),
  ].sort((a, b) => (a.id < b.id ? 1 : -1));
  res.json({ posts: items, nextCursor: ids.length > PAGE_SIZE ? ids[PAGE_SIZE - 1] : null });
});
