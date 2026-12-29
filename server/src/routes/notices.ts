import { Router } from 'express';
import { z } from 'zod';
import { Notice } from '../models/Notice.js';
import { requireAuth } from '../middleware/auth.js';
import { noticesOf } from '../lib/notices.js';

export const noticesRouter = Router();
noticesRouter.use(requireAuth);

noticesRouter.get('/', async (req, res) => {
  res.json({ notices: await noticesOf(req.userId) });
});

noticesRouter.get('/unread-count', async (req, res) => {
  res.json({ count: (await noticesOf(req.userId, true)).length });
});

/** Lidos até este: o que chegou enquanto a pessoa olhava continua novo. */
noticesRouter.put('/read', async (req, res) => {
  const { until } = z.object({ until: z.string().regex(/^[0-9a-f]{24}$/i, 'Aviso inválido.') }).parse(req.body);
  await Notice.updateMany({ to: req.userId, read: false, _id: { $lte: until } }, { read: true });
  res.status(204).end();
});
