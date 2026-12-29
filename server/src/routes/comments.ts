import { Router } from 'express';
import type { QueryFilter } from 'mongoose';
import { z } from 'zod';
import { Comment, type CommentDoc } from '../models/Comment.js';
import { Shirt, visibleTo } from '../models/Shirt.js';
import type { Viewer } from '../models/Friendship.js';
import { toPerson } from '../models/User.js';
import { requireAuth } from '../middleware/auth.js';
import { byUser, limiter } from '../lib/limits.js';
import { notFound } from '../lib/errors.js';
import { tellComment } from '../lib/notices.js';

export const commentsRouter = Router({ mergeParams: true });
commentsRouter.use(requireAuth);

const CommentBody = z.object({
  text: z.string('Escreva um comentário.').trim().min(1, 'Escreva um comentário.').max(500, 'Use no máximo 500 caracteres.'),
});

async function findVisibleShirt(shirtId: string, viewer: Viewer) {
  const shirt = await Shirt.findOne({ _id: shirtId, ...(await visibleTo(viewer)) }, 'owner').lean();
  if (!shirt) throw notFound('Camisa não encontrada.');
  return shirt;
}

function serialize(comment: any, viewerId: string, shirtOwner: string) {
  const author = toPerson(comment.author);
  return {
    id: comment._id.toString(),
    text: comment.text,
    author,
    canDelete: author.id === viewerId || shirtOwner === viewerId,
    createdAt: comment.createdAt.getTime(),
  };
}

commentsRouter.get('/', async (req, res) => {
  const { shirtId } = req.params as { shirtId: string };
  const shirt = await findVisibleShirt(shirtId, req);
  const comments = await Comment.find({ shirt: shirtId }).sort({ _id: 1 }).populate('author', 'name avatar').lean();
  res.json({ comments: comments.map((c) => serialize(c, req.viewerId, shirt.owner.toString())) });
});

commentsRouter.post('/', limiter({ minutes: 10, limit: 60, by: byUser }), async (req, res) => {
  const { shirtId } = req.params as { shirtId: string };
  const { text } = CommentBody.parse(req.body);
  const shirt = await findVisibleShirt(shirtId, req);
  const comment = await Comment.create({ shirt: shirtId, author: req.userId, text });
  await Shirt.updateOne({ _id: shirtId }, { $inc: { commentCount: 1 } });
  await tellComment(req.userId, shirt, comment._id);
  await comment.populate('author', 'name avatar');
  res.status(201).json({ comment: serialize(comment, req.userId, shirt.owner.toString()) });
});

/** Quem escreveu pode apagar; o dono da camisa também. */
commentsRouter.delete('/:commentId', async (req, res) => {
  const { shirtId, commentId } = req.params as { shirtId: string; commentId: string };
  const shirt = await findVisibleShirt(shirtId, req);
  const filter: QueryFilter<CommentDoc> = { _id: commentId, shirt: shirtId };
  if (shirt.owner.toString() !== req.userId) filter.author = req.userId;
  const { deletedCount } = await Comment.deleteOne(filter);
  if (!deletedCount) throw notFound('Comentário não encontrado.');
  await Shirt.updateOne({ _id: shirtId }, { $inc: { commentCount: -1 } });
  res.status(204).end();
});
