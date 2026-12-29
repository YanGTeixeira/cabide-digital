import { Router } from 'express';
import { Block } from '../models/Block.js';
import { Deal } from '../models/Deal.js';
import { Friendship, pairKey } from '../models/Friendship.js';
import { User, toPerson } from '../models/User.js';
import { requireAuth } from '../middleware/auth.js';
import { badRequest, notFound } from '../lib/errors.js';

export const blocksRouter = Router();
blocksRouter.use(requireAuth);

blocksRouter.get('/', async (req, res) => {
  const rows = await Block.find({ by: req.userId }).sort({ _id: -1 }).populate('who', 'name avatar').lean();
  res.json({ people: rows.map((r) => toPerson(r.who)).filter((p) => p.id) });
});

/** Desfaz a amizade e as propostas sem resposta. O que já foi combinado segue, para ninguém ficar sem a camisa ou o dinheiro. */
blocksRouter.put('/:userId', async (req, res) => {
  const [me, other] = [req.userId, String(req.params.userId)];
  if (other === me) throw badRequest('Não dá para bloquear você mesmo.');
  if (!(await User.exists({ _id: other }))) throw notFound('Usuário não encontrado.');
  await Block.updateOne({ by: me, who: other }, {}, { upsert: true });
  await Friendship.deleteOne({ pair: pairKey(me, other) });
  // sobe a versão: um aceite no mesmo instante é recusado em vez de passar por cima
  await Deal.updateMany({ status: 'open', $or: [{ a: me, b: other }, { a: other, b: me }] }, { $set: { status: 'cancelled' }, $inc: { __v: 1 } });
  res.json({ blocked: true });
});

blocksRouter.delete('/:userId', async (req, res) => {
  await Block.deleteOne({ by: req.userId, who: req.params.userId });
  res.json({ blocked: false });
});
