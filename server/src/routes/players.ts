import { Router } from 'express';
import { SUMMARY_PROJECTION, Shirt, toSummary, visibleTo } from '../models/Shirt.js';
import { History, toHistory } from '../models/History.js';
import { requireAuth } from '../middleware/auth.js';
import { notFound } from '../lib/errors.js';
import { slug } from '../lib/text.js';

export const playersRouter = Router();
playersRouter.use(requireAuth);

/** Camisas de um jogador, as que ele assinou e onde ele é ídolo. O endereço é o nome sem acento. */
playersRouter.get('/:slug', async (req, res) => {
  const key = slug(req.params.slug);
  const shirts = await Shirt.find({ $and: [{ people: key }, await visibleTo(req)] }, SUMMARY_PROJECTION)
    .sort({ _id: -1 })
    .limit(200)
    .lean();
  const idols = (await History.find({ kind: 'idol', status: 'approved' }).lean()).filter((h) => slug(h.name) === key);
  const names = [...shirts.flatMap((s) => [s.player, ...(s.autographs ?? []).map((a) => a.signer)]), ...idols.map((h) => h.name)];
  const name = names.find((n) => n && slug(n) === key);
  if (!name) throw notFound('Jogador não encontrado.');
  res.json({
    name,
    idols: idols.map(toHistory),
    worn: shirts.filter((s) => slug(s.player ?? '') === key).map((s) => toSummary(s, req.viewerId)),
    signed: shirts.filter((s) => s.autographs?.some((a) => slug(a.signer) === key)).map((s) => toSummary(s, req.viewerId)),
  });
});
