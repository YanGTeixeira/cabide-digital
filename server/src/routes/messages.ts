import { Router } from 'express';
import mongoose from 'mongoose';
import { Message } from '../models/Message.js';
import { User } from '../models/User.js';
import { requireAuth, type AuthedRequest } from '../middleware/auth.js';

export const messagesRouter = Router();
messagesRouter.use(requireAuth);

function serializeMessage(m: any, viewerId: string) {
  return {
    id: m._id.toString(),
    text: m.text,
    fromMe: m.from.toString() === viewerId,
    createdAt: m.createdAt.getTime(),
  };
}

/** GET /api/messages/conversations — uma linha por pessoa com quem você já
 *  trocou mensagem, com a última mensagem e quantas estão sem ler. */
messagesRouter.get('/conversations', async (req: AuthedRequest, res) => {
  const userId = new mongoose.Types.ObjectId(req.userId);

  const groups = await Message.aggregate([
    { $match: { $or: [{ from: userId }, { to: userId }] } },
    { $sort: { createdAt: -1 } },
    {
      $group: {
        _id: { $cond: [{ $eq: ['$from', userId] }, '$to', '$from'] },
        lastText: { $first: '$text' },
        lastAt: { $first: '$createdAt' },
        lastFromMe: { $first: { $eq: ['$from', userId] } },
        unreadCount: {
          $sum: { $cond: [{ $and: [{ $eq: ['$to', userId] }, { $eq: ['$read', false] }] }, 1, 0] },
        },
      },
    },
    { $sort: { lastAt: -1 } },
  ]);

  const otherIds = groups.map((g) => g._id);
  const users = await User.find({ _id: { $in: otherIds } }, 'name avatar');
  const userMap = new Map(users.map((u) => [u._id.toString(), u]));

  const conversations = groups
    .map((g) => {
      const other = userMap.get(g._id.toString());
      if (!other) return null;
      return {
        userId: other._id.toString(),
        userName: other.name,
        userAvatar: other.avatar,
        lastMessageText: g.lastText,
        lastMessageAt: new Date(g.lastAt).getTime(),
        lastMessageFromMe: g.lastFromMe,
        unreadCount: g.unreadCount,
      };
    })
    .filter(Boolean);

  res.json({ conversations });
});

/** GET /api/messages/:userId — thread completo com uma pessoa; marca as
 *  mensagens dela como lidas ao buscar. */
messagesRouter.get('/:userId', async (req: AuthedRequest, res) => {
  const me = req.userId!;
  const other = req.params.userId;

  const messages = await Message.find({
    $or: [
      { from: me, to: other },
      { from: other, to: me },
    ],
  })
    .sort({ createdAt: 1 })
    .limit(300);

  await Message.updateMany({ from: other, to: me, read: false }, { $set: { read: true } });

  res.json({ messages: messages.map((m) => serializeMessage(m, me)) });
});

/** POST /api/messages/:userId — envia uma mensagem pra essa pessoa. */
messagesRouter.post('/:userId', async (req: AuthedRequest, res) => {
  const me = req.userId!;
  const other = req.params.userId;

  if (other === me) {
    res.status(400).json({ error: 'Não dá pra mandar mensagem pra você mesmo.' });
    return;
  }
  const text = String(req.body?.text || '').trim();
  if (!text) {
    res.status(400).json({ error: 'Escreve alguma coisa antes de enviar.' });
    return;
  }
  if (text.length > 2000) {
    res.status(400).json({ error: 'Mensagem muito longa.' });
    return;
  }

  const recipient = await User.findById(other);
  if (!recipient) {
    res.status(404).json({ error: 'Usuário não encontrado.' });
    return;
  }

  const message = await Message.create({ from: me, to: other, text });
  res.status(201).json({ message: serializeMessage(message, me) });
});
