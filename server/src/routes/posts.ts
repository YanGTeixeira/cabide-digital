import { Router } from 'express';
import { z } from 'zod';
import { assertFreshImages, attachImages } from '../models/Image.js';
import { Post } from '../models/Post.js';
import { Shirt, visibleTo } from '../models/Shirt.js';
import { requireAuth } from '../middleware/auth.js';
import { badRequest, notFound } from '../lib/errors.js';
import { byUser, limiter } from '../lib/limits.js';
import { tellLike } from '../lib/notices.js';
import { removePosts, toPosts } from '../lib/posts.js';
import { UPLOAD_PREFIX } from '../lib/storage.js';
import { text } from '../lib/text.js';

export const postsRouter = Router();
postsRouter.use(requireAuth);

const PostBody = z.object({
  text: text(2000).default(''),
  photos: z
    .array(z.string().startsWith(UPLOAD_PREFIX, 'Foto inválida.'))
    .max(4, 'São no máximo 4 fotos por publicação.')
    .refine((list) => new Set(list).size === list.length, 'A mesma foto aparece duas vezes.')
    .default([]),
  shirt: z.string().regex(/^[0-9a-f]{24}$/i, 'Camisa inválida.').nullable().default(null),
  visibility: z.enum(['public', 'friends']).default('public'),
});

postsRouter.post('/', limiter({ minutes: 10, limit: 20, by: byUser }), async (req, res) => {
  const data = PostBody.parse(req.body);
  if (!data.text && !data.photos.length && !data.shirt) throw badRequest('Escreva algo ou escolha uma foto.');
  if (data.shirt && !(await Shirt.exists({ _id: data.shirt, owner: req.userId }))) throw badRequest('Essa camisa não está mais na sua coleção.');
  await assertFreshImages(req.userId, data.photos);
  const post = await Post.create({ ...data, owner: req.userId });
  await attachImages(data.photos);
  await post.populate('owner', 'name avatar');
  res.status(201).json({ post: (await toPosts([post.toObject()], req))[0] });
});

postsRouter.get('/:id', async (req, res) => {
  const post = await Post.findOne({ $and: [{ _id: req.params.id }, await visibleTo(req)] }).populate('owner', 'name avatar').lean();
  if (!post) throw notFound('Publicação não encontrada.');
  res.json({ post: (await toPosts([post], req))[0] });
});

postsRouter.put('/:id/like', async (req, res) => {
  const { liked } = z.object({ liked: z.boolean() }).parse(req.body);
  const post = await Post.findOneAndUpdate(
    { $and: [{ _id: req.params.id }, await visibleTo(req)] },
    liked ? { $addToSet: { likedBy: req.userId } } : { $pull: { likedBy: req.userId } },
    { returnDocument: 'after' }
  ).lean();
  if (!post) throw notFound('Publicação não encontrada.');
  if (liked) await tellLike(req.userId, { post });
  res.json({ likeCount: post.likedBy.length, likedByMe: liked });
});

postsRouter.delete('/:id', async (req, res) => {
  if (!(await removePosts({ _id: req.params.id, owner: req.userId }))) throw notFound('Publicação não encontrada.');
  res.status(204).end();
});
