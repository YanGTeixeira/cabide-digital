import { Router } from 'express';
import { User, toPublicUser } from '../models/User.js';
import { requireAuth, type AuthedRequest } from '../middleware/auth.js';

export const profileRouter = Router();

profileRouter.put('/', requireAuth, async (req: AuthedRequest, res) => {
  const { name, age, location, bio, teams, avatar } = req.body as Record<string, string | null | undefined>;
  const update: Record<string, unknown> = {};
  if (name !== undefined) update.name = String(name).trim() || 'Colecionador(a)';
  if (age !== undefined) update.age = age;
  if (location !== undefined) update.location = location;
  if (bio !== undefined) update.bio = bio;
  if (teams !== undefined) update.teams = teams;
  if (avatar !== undefined) update.avatar = avatar;

  const user = await User.findByIdAndUpdate(req.userId, update, { new: true });
  if (!user) {
    res.status(404).json({ error: 'Usuário não encontrado.' });
    return;
  }
  res.json({ user: toPublicUser(user) });
});
