import { Router } from 'express';
import { SUMMARY_PROJECTION, Shirt, toSummary, visibleTo } from '../models/Shirt.js';
import { requireAuth } from '../middleware/auth.js';
import { notFound } from '../lib/errors.js';
import { slug } from '../lib/text.js';

export const playersRouter = Router();
playersRouter.use(requireAuth);

/** Camisas de um jogador e as que ele assinou. O endereço é o nome sem acento. */
playersRouter.get('/:slug', async (req, res) => {
  const key = slug(req.params.slug);
  const shirts = await Shirt.find({ $and: [{ people: key }, await visibleTo(req.userId)] }, SUMMARY_PROJECTION)
    .sort({ _id: -1 })
    .limit(200)
    .lean();
  const names = shirts.flatMap((s) => [s.player, ...(s.autographs ?? []).map((a) => a.signer)]);
  const name = names.find((n) => n && slug(n) === key);
  if (!name) throw notFound('Jogador não encontrado.');
  res.json({
    name,
    worn: shirts.filter((s) => slug(s.player ?? '') === key).map((s) => toSummary(s, req.userId)),
    signed: shirts.filter((s) => s.autographs?.some((a) => slug(a.signer) === key)).map((s) => toSummary(s, req.userId)),
  });
});
