import { Router } from 'express';
import { z } from 'zod';
import { User, toOwnUser } from '../models/User.js';
import { assertOwnImages, attachImages, discardImages } from '../models/Image.js';
import { requireAuth } from '../middleware/auth.js';
import { notFound } from '../lib/errors.js';

export const profileRouter = Router();

const ProfileBody = z
  .object({
    name: z.string().trim().min(1, 'Informe seu nome.').max(80, 'Nome longo demais.'),
    age: z.string().trim().max(3, 'Idade inválida.'),
    location: z.string().trim().max(120),
    bio: z.string().trim().max(1000, 'A bio pode ter até 1000 caracteres.'),
    teams: z.string().trim().max(300),
    avatar: z.string().max(200).nullable(),
  })
  .partial();

profileRouter.put('/', requireAuth, async (req, res) => {
  const patch = ProfileBody.parse(req.body);
  const user = await User.findById(req.userId);
  if (!user) throw notFound('Usuário não encontrado.');

  const previous = user.avatar;
  const changed = patch.avatar !== undefined && patch.avatar !== previous;
  if (changed && patch.avatar) await assertOwnImages(req.userId, [patch.avatar]);
  user.set(patch);
  await user.save();
  if (changed) {
    if (patch.avatar) await attachImages([patch.avatar]);
    if (previous) await discardImages([previous]);
  }
  res.json({ user: toOwnUser(user) });
});
