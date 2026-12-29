import { Router } from 'express';
import { z } from 'zod';
import { User, toPerson, toPublicUser } from '../models/User.js';
import { SUMMARY_PROJECTION, Shirt, toSummary, visibleTo } from '../models/Shirt.js';
import { Block, blockedIdsOf, isBlocked } from '../models/Block.js';
import { Friendship, friendIdsOf, relationshipFor } from '../models/Friendship.js';
import { Post } from '../models/Post.js';
import { toPosts } from '../lib/posts.js';
import { slug } from '../lib/text.js';
import { thumbUrl } from '../lib/storage.js';
import { roomsOf } from './rooms.js';
import { sponsorOf, sponsorsOf } from './sponsors.js';
import { wishesOf } from './wishes.js';
import { reputationOf } from '../lib/deals.js';
import { openToRead, requireAuth } from '../middleware/auth.js';
import { notFound } from '../lib/errors.js';

export const usersRouter = Router();
usersRouter.use(openToRead);

usersRouter.get('/:id/wishes', async (req, res) => {
  res.json(await wishesOf(req.params.id, req));
});

const SearchQuery = z.object({ q: z.string().trim().max(80).default('') });

/** Busca por nome, pra encontrar amigos. Só com conta: lista de gente não fica aberta na internet. */
usersRouter.get('/', requireAuth, async (req, res) => {
  const { q } = SearchQuery.parse(req.query);
  if (q.length < 2) {
    res.json({ users: [] });
    return;
  }
  const pattern = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const users = await User.find({ _id: { $nin: [req.userId, ...(await blockedIdsOf(req.userId))] }, name: { $regex: pattern, $options: 'i' } }, 'name avatar')
    .limit(20)
    .lean();
  res.json({ users: users.map(toPerson) });
});

const SUGGESTED = 6;
/** Quem coleciona os mesmos times, contando só camisas que quem olha pode ver. Sem time em comum, as maiores coleções. */
usersRouter.get('/suggestions', async (req, res) => {
  const me = req.userId;
  const [known, mine] = me ? await Promise.all([Friendship.find({ $or: [{ requester: me }, { recipient: me }] }, 'requester recipient').lean(), Shirt.distinct('team', { owner: me })]) : [[], []];
  const teams = new Set((mine as string[]).map(slug).filter(Boolean));
  const skip = [...(me ? [me] : []), ...known.flatMap((f) => [f.requester, f.recipient])];
  const shirts = await Shirt.find({ $and: [{ owner: { $nin: skip } }, await visibleTo(req)] }, 'owner team front').sort({ _id: -1 }).limit(3000).lean();

  const people = new Map<string, { total: number; shared: Map<string, number>; thumbs: string[] }>();
  for (const s of shirts) {
    const key = String(s.owner);
    const p = people.get(key) ?? { total: 0, shared: new Map<string, number>(), thumbs: [] as string[] };
    people.set(key, p);
    p.total++;
    if (teams.has(slug(s.team))) p.shared.set(s.team, (p.shared.get(s.team) ?? 0) + 1);
    const thumb = thumbUrl(s.front);
    if (thumb && p.thumbs.length < 3) p.thumbs.push(thumb);
  }
  const common = (p: { shared: Map<string, number> }) => [...p.shared.values()].reduce((a, b) => a + b, 0);
  const best = [...people].sort(([, a], [, b]) => common(b) - common(a) || b.total - a.total).slice(0, SUGGESTED);
  const users = new Map((await User.find({ _id: { $in: best.map(([id]) => id) } }, 'name avatar').lean()).map((u) => [String(u._id), u]));
  res.json({
    people: best
      .filter(([id]) => users.has(id))
      .map(([id, p]) => ({
        ...toPerson(users.get(id)),
        count: p.total,
        team: [...p.shared].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null,
        thumbs: p.thumbs,
      })),
  });
});

usersRouter.get('/:id', async (req, res) => {
  const user = await User.findById(req.params.id).lean();
  // quem foi bloqueado não encontra a pessoa; quem bloqueou ainda abre, para poder desfazer
  if (!user || (req.userId && (await Block.exists({ by: user._id, who: req.userId })))) throw notFound('Usuário não encontrado.');
  res.json({
    // a idade é só para quem tem conta
    user: { ...toPublicUser(user), ...(!req.userId && { age: '' }) },
    blocked: await isBlocked(req.userId, user._id.toString()),
    relationship: await relationshipFor(req, user._id.toString()),
    reputation: await reputationOf(user._id.toString()),
    counts: { posts: await Post.countDocuments({ $and: [{ owner: user._id }, await visibleTo(req)] }), friends: (await friendIdsOf(user._id.toString())).length },
  });
});

usersRouter.get('/:id/shirts', async (req, res) => {
  const shirts = await Shirt.find({ $and: [{ owner: req.params.id }, await visibleTo(req)] }, SUMMARY_PROJECTION)
    .sort({ _id: -1 })
    .lean();
  res.json({ shirts: shirts.map((s) => toSummary(s, req.viewerId)) });
});

const POSTS = 10;
const PostsQuery = z.object({ cursor: z.string().regex(/^[0-9a-f]{24}$/i, 'Cursor inválido.').optional() });
usersRouter.get('/:id/posts', async (req, res) => {
  const { cursor } = PostsQuery.parse(req.query);
  const rows = await Post.find({ $and: [{ owner: req.params.id, ...(cursor && { _id: { $lt: cursor } }) }, await visibleTo(req)] })
    .sort({ _id: -1 })
    .limit(POSTS + 1)
    .populate('owner', 'name avatar')
    .lean();
  const page = rows.slice(0, POSTS);
  res.json({ posts: await toPosts(page, req), nextCursor: rows.length > POSTS ? page[POSTS - 1]._id.toString() : null });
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
