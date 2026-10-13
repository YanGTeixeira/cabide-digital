import { Router } from 'express';
import { User, toPublicUser } from '../models/User.js';
import { Shirt } from '../models/Shirt.js';
import { requireAuth, type AuthedRequest } from '../middleware/auth.js';

export const usersRouter = Router();
usersRouter.use(requireAuth);

/** Perfil público — mesmos campos do "me", exceto o e-mail. */
usersRouter.get('/:id', async (req, res) => {
  const user = await User.findById(req.params.id);
  if (!user) {
    res.status(404).json({ error: 'Usuário não encontrado.' });
    return;
  }
  const { email: _email, ...publicFields } = toPublicUser(user);
  res.json({ user: publicFields });
});

/** Camisas de qualquer conta — mesmo formato de /api/shirts, mas sem o
 *  escopo de dono (qualquer usuário logado pode ver a coleção de outro). */
usersRouter.get('/:id/shirts', async (req: AuthedRequest, res) => {
  const shirts = await Shirt.find({ owner: req.params.id }).sort({ createdAt: -1 });
  const viewerId = req.userId;
  res.json({
    shirts: shirts.map((s) => ({
      id: s._id.toString(),
      name: s.name,
      year: s.year,
      team: s.team,
      size: s.size,
      type: s.type,
      model: s.garmentModel,
      condition: s.condition,
      tags: s.tags,
      details: s.details,
      status: s.status,
      price: s.price,
      front: s.front,
      back: s.back,
      gallery: s.gallery,
      color: s.color,
      favorite: false, // "favorito" é um conceito pessoal do dono, não expomos pra quem visita
      likeCount: s.likedBy.length,
      likedByMe: viewerId ? s.likedBy.some((id) => id.toString() === viewerId) : false,
      commentCount: s.commentCount || 0,
      createdAt: s.createdAt.getTime(),
    })),
  });
});
