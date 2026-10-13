import { Router } from 'express';
import { Shirt } from '../models/Shirt.js';
import { User } from '../models/User.js';
import { requireAuth, type AuthedRequest } from '../middleware/auth.js';

export const feedRouter = Router();
feedRouter.use(requireAuth);

const PAGE_SIZE = 10;

/**
 * GET /api/feed?cursor=<ISO date>
 * Retorna as camisas mais recentes de TODOS os usuários (não só as suas),
 * mais antigas que `cursor`, pra viabilizar scroll infinito.
 */
feedRouter.get('/', async (req: AuthedRequest, res) => {
  const cursor = req.query.cursor as string | undefined;
  const filter: Record<string, unknown> = {};
  if (cursor) filter.createdAt = { $lt: new Date(cursor) };

  const shirts = await Shirt.find(filter)
    .sort({ createdAt: -1 })
    .limit(PAGE_SIZE)
    .populate('owner', 'name avatar');

  const posts = shirts.map((s) => {
    const owner = s.owner as any;
    console.log('s', s);
    return {
      id: s._id.toString(),
      ownerId: owner._id.toString(),
      ownerName: owner.name,
      ownerAvatar: owner.avatar,
      isMine: owner._id.toString() === req.userId,
      name: s.name,
      team: s.team,
      year: s.year,
      details: s.details,
      front: s.front,
      color: s.color,
      status: s.status,
      price: s.price,
      likeCount: s.likedBy.length,
      likedByMe: s.likedBy.some((id) => id.toString() === req.userId),
      commentCount: s.commentCount || 0,
      createdAt: s.createdAt.getTime(),
    };
  });

  const nextCursor = shirts.length === PAGE_SIZE ? shirts[shirts.length - 1].createdAt.toISOString() : null;
  res.json({ posts, nextCursor });
});

/** GET /api/feed/:id — detalhe completo de um post (pra abrir o modal de
 *  detalhe/3D a partir do feed), com os mesmos campos de uma camisa normal. */
feedRouter.get('/:id', async (req: AuthedRequest, res) => {
  const shirt = await Shirt.findById(req.params.id).populate('owner', 'name avatar');
  if (!shirt) {
    res.status(404).json({ error: 'Post não encontrado.' });
    return;
  }
  const owner = shirt.owner as any;
  res.json({
    shirt: {
      id: shirt._id.toString(),
      name: shirt.name,
      year: shirt.year,
      team: shirt.team,
      size: shirt.size,
      type: shirt.type,
      model: shirt.garmentModel,
      condition: shirt.condition,
      tags: shirt.tags,
      details: shirt.details,
      status: shirt.status,
      price: shirt.price,
      front: shirt.front,
      back: shirt.back,
      gallery: shirt.gallery,
      color: shirt.color,
      favorite: false,
      likeCount: shirt.likedBy.length,
      likedByMe: shirt.likedBy.some((id) => id.toString() === req.userId),
      commentCount: shirt.commentCount || 0,
      createdAt: shirt.createdAt.getTime(),
    },
    ownerId: owner._id.toString(),
    ownerName: owner.name,
    ownerAvatar: owner.avatar,
  });
});

feedRouter.post('/:id/like', async (req: AuthedRequest, res) => {
  const shirt = await Shirt.findById(req.params.id);
  if (!shirt) {
    res.status(404).json({ error: 'Post não encontrado.' });
    return;
  }
  const userId = req.userId!;
  const already = shirt.likedBy.some((id) => id.toString() === userId);
  if (already) {
    shirt.likedBy = shirt.likedBy.filter((id) => id.toString() !== userId);
  } else {
    shirt.likedBy.push(userId as any);
  }
  await shirt.save();
  res.json({ likeCount: shirt.likedBy.length, likedByMe: !already });
});

/** Garante que o feed nunca fica vazio na primeira execução: cria alguns
 *  usuários e camisas de exemplo se o banco estiver totalmente vazio. */
export async function seedIfEmpty(): Promise<void> {
  const bcrypt = await import('bcryptjs');
  const userCount = await User.countDocuments();
  if (userCount > 0) return;

  console.log('[seed] Banco vazio — criando alguns colecionadores e camisas de exemplo...');
  const passwordHash = await bcrypt.hash('cabide123', 10);
  const seedUsers = [
    { name: 'Marina Costa', email: 'marina@example.com' },
    { name: 'Pedro Almeida', email: 'pedro@example.com' },
    { name: 'Júlia Ferreira', email: 'julia@example.com' },
  ];
  const created = await User.insertMany(seedUsers.map((u) => ({ ...u, passwordHash })));

  const swatches = ['#3a4a5c', '#5c3a3a', '#3a5c47', '#5c4a3a', '#4a3a5c'];
  const teams = ['Flamengo', 'Palmeiras', 'Seleção Brasileira', 'Corinthians', 'Grêmio'];
  const captions = [
    'Chegou hoje, ainda nem acredito.',
    'Depois de meses procurando, finalmente na coleção.',
    'Peça rara, veio direto de um brechó.',
  ];

  const shirtDocs = created.flatMap((user, ui) =>
    [0, 1].map((i) => ({
      owner: user._id,
      name: `${teams[(ui + i) % teams.length]} ${1990 + ui * 7 + i}`,
      year: 1990 + ui * 7 + i,
      team: teams[(ui + i) % teams.length],
      status: 'colecao',
      front: null,
      color: swatches[(ui + i) % swatches.length],
      details: captions[(ui + i) % captions.length],
      type: 'Primeira camisa',
      garmentModel: 'Manga curta',
    }))
  );
  await Shirt.insertMany(shirtDocs);
  console.log(`[seed] Criados ${created.length} usuários de exemplo (senha: cabide123) e ${shirtDocs.length} camisas.`);
}
