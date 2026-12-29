import { Router } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { Block, isBlocked } from '../models/Block.js';
import { assertFreshImages, attachImages } from '../models/Image.js';
import { Message, type MessageDoc } from '../models/Message.js';
import { User, toPerson } from '../models/User.js';
import { requireAuth } from '../middleware/auth.js';
import { byUser, limiter } from '../lib/limits.js';
import { HttpError, badRequest, notFound } from '../lib/errors.js';
import { UPLOAD_PREFIX, thumbUrl } from '../lib/storage.js';

export const messagesRouter = Router();
messagesRouter.use(requireAuth);

const PAGE_SIZE = 50;

const serialize = (m: Pick<MessageDoc, '_id' | 'text' | 'photo' | 'from' | 'read' | 'createdAt'>, viewerId: string) => ({
  id: m._id.toString(),
  text: m.text,
  photo: m.photo ? { url: m.photo, thumb: thumbUrl(m.photo) } : null,
  fromMe: m.from.toString() === viewerId,
  read: m.read,
  createdAt: m.createdAt.getTime(),
});

/** Quem esta pessoa bloqueou: a conversa sai da lista e volta se desbloquear. */
const mutedBy = (userId: string) => Block.distinct('who', { by: userId });

messagesRouter.get('/unread-count', async (req, res) => {
  res.json({ count: await Message.countDocuments({ to: req.userId, read: false, from: { $nin: await mutedBy(req.userId) } }) });
});

/** Uma linha por pessoa, com a última mensagem e quantas estão sem ler. */
messagesRouter.get('/conversations', async (req, res) => {
  const me = new mongoose.Types.ObjectId(req.userId);
  const groups = await Message.aggregate([
    { $match: { $or: [{ from: me }, { to: me }] } },
    { $sort: { _id: -1 } },
    {
      $group: {
        _id: { $cond: [{ $eq: ['$from', me] }, '$to', '$from'] },
        lastText: { $first: '$text' },
        lastPhoto: { $first: '$photo' },
        lastAt: { $first: '$createdAt' },
        lastFromMe: { $first: { $eq: ['$from', me] } },
        unreadCount: { $sum: { $cond: [{ $and: [{ $eq: ['$to', me] }, { $eq: ['$read', false] }] }, 1, 0] } },
      },
    },
    { $sort: { lastAt: -1 } },
  ]);
  const users = await User.find({ _id: { $in: groups.map((g) => g._id), $nin: await mutedBy(req.userId) } }, 'name avatar').lean();
  const byId = new Map(users.map((u) => [u._id.toString(), u]));
  res.json({
    conversations: groups
      .filter((g) => byId.has(g._id.toString()))
      .map((g) => ({
        user: toPerson(byId.get(g._id.toString())),
        lastMessageText: g.lastText,
        lastMessageIsPhoto: !!g.lastPhoto,
        lastMessageAt: new Date(g.lastAt).getTime(),
        lastMessageFromMe: g.lastFromMe,
        unreadCount: g.unreadCount,
      })),
  });
});

const ThreadQuery = z.object({ before: z.string().regex(/^[0-9a-f]{24}$/i, 'Cursor inválido.').optional() });

/**
 * As 50 mensagens mais recentes (em ordem cronológica); `before` traz as anteriores.
 * Abrir a conversa marca como lidas as que chegaram.
 */
messagesRouter.get('/:userId', async (req, res) => {
  const me = req.userId;
  const other = req.params.userId;
  const { before } = ThreadQuery.parse(req.query);
  const rows = await Message.find({
    $or: [
      { from: me, to: other },
      { from: other, to: me },
    ],
    ...(before && { _id: { $lt: before } }),
  })
    .sort({ _id: -1 })
    .limit(PAGE_SIZE + 1)
    .lean();
  if (!before) await Message.updateMany({ from: other, to: me, read: false }, { read: true });
  res.json({
    messages: rows.slice(0, PAGE_SIZE).reverse().map((m) => serialize(m, me)),
    hasMore: rows.length > PAGE_SIZE,
  });
});

const MessageBody = z.object({
  text: z.string('Escreva uma mensagem.').trim().max(2000, 'Use no máximo 2000 caracteres.').default(''),
  photo: z.string().startsWith(UPLOAD_PREFIX, 'Foto inválida.').nullable().default(null),
});

messagesRouter.post('/:userId', limiter({ minutes: 10, limit: 120, by: byUser }), async (req, res) => {
  const me = req.userId;
  const other = req.params.userId as string;
  const { text, photo } = MessageBody.parse(req.body);
  if (!text && !photo) throw badRequest('Escreva uma mensagem.');
  if (other === me) throw badRequest('Não dá pra mandar mensagem pra você mesmo.');
  if (!(await User.exists({ _id: other }))) throw notFound('Usuário não encontrado.');
  if (await isBlocked(me, other)) throw new HttpError(403, 'blocked', 'Vocês não podem trocar mensagens.');
  const photos = photo ? [photo] : [];
  await assertFreshImages(me, photos);
  const message = await Message.create({ from: me, to: other, text, photo });
  await attachImages(photos);
  res.status(201).json({ message: serialize(message, me) });
});
