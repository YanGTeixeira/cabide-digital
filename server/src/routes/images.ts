import express, { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { byUser, limiter } from '../lib/limits.js';
import { badRequest } from '../lib/errors.js';
import { storeImage, thumbUrl } from '../lib/storage.js';
import { Image, assertRoomFor } from '../models/Image.js';

export const imagesRouter = Router();

/** Recebe a foto crua no corpo (Content-Type: image/*). Ela só fica definitiva quando algo a usa. */
imagesRouter.post('/', requireAuth, limiter({ minutes: 60, limit: 300, by: byUser }), express.raw({ type: 'image/*', limit: '25mb' }), async (req, res) => {
  if (!Buffer.isBuffer(req.body) || !req.body.length) throw badRequest('Envie uma imagem.', 'bad_image');
  await assertRoomFor(req.userId);
  const { url, color } = await storeImage(req.body);
  await Image.create({ url, owner: req.userId });
  res.status(201).json({ url, thumb: thumbUrl(url), color });
});
