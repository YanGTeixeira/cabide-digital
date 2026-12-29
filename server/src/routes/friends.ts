import { Router } from 'express';
import { isBlocked } from '../models/Block.js';
import { Friendship, pairKey, relationshipBetween } from '../models/Friendship.js';
import { User, toPerson } from '../models/User.js';
import { requireAuth } from '../middleware/auth.js';
import { byUser, limiter } from '../lib/limits.js';
import { badRequest, notFound } from '../lib/errors.js';
import { tellFriend } from '../lib/notices.js';

export const friendsRouter = Router();
friendsRouter.use(requireAuth);

friendsRouter.get('/', async (req, res) => {
  const me = req.userId;
  const rows = await Friendship.find({ $or: [{ requester: me }, { recipient: me }] })
    .sort({ _id: -1 })
    .populate('requester recipient', 'name avatar')
    .lean();
  const friends: ReturnType<typeof toPerson>[] = [];
  const incoming: typeof friends = [];
  const outgoing: typeof friends = [];
  for (const row of rows) {
    const requester = toPerson(row.requester);
    const sentByMe = requester.id === me;
    const person = sentByMe ? toPerson(row.recipient) : requester;
    if (!person.id) continue;
    (row.accepted ? friends : sentByMe ? outgoing : incoming).push(person);
  }
  res.json({ friends, incoming, outgoing });
});

/** Envia um pedido — ou aceita, se a outra pessoa já tinha pedido antes. */
friendsRouter.put('/:userId', limiter({ minutes: 60, limit: 100, by: byUser }), async (req, res) => {
  const me = req.userId;
  const other = req.params.userId as string;
  if (other === me) throw badRequest('Você não pode adicionar a si mesmo.');
  if (!(await User.exists({ _id: other })) || (await isBlocked(me, other))) throw notFound('Usuário não encontrado.');

  const pair = pairKey(me, other);
  const accepted = await Friendship.updateOne({ pair, recipient: me }, { accepted: true });
  if (accepted.modifiedCount) await tellFriend(me, other);
  if (!accepted.matchedCount) {
    await Friendship.updateOne({ pair }, { $setOnInsert: { requester: me, recipient: other } }, { upsert: true });
  }
  res.json({ relationship: await relationshipBetween(me, other) });
});

/** Cancela, recusa ou desfaz — em qualquer caso, a relação deixa de existir. */
friendsRouter.delete('/:userId', async (req, res) => {
  await Friendship.deleteOne({ pair: pairKey(req.userId, req.params.userId) });
  res.json({ relationship: 'none' });
});
