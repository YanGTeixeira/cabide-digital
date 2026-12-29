import { Router } from 'express';
import type { QueryFilter } from 'mongoose';
import { z } from 'zod';
import { blockedIdsOf } from '../models/Block.js';
import { Comment, type CommentDoc } from '../models/Comment.js';
import { Post } from '../models/Post.js';
import { Shirt, visibleTo } from '../models/Shirt.js';
import type { Viewer } from '../models/Friendship.js';
import { toPerson } from '../models/User.js';
import { openToRead } from '../middleware/auth.js';
import { byUser, limiter } from '../lib/limits.js';
import { notFound } from '../lib/errors.js';
import { tellComment } from '../lib/notices.js';

const CommentBody = z.object({
  text: z.string('Escreva um comentário.').trim().min(1, 'Escreva um comentário.').max(500, 'Use no máximo 500 caracteres.'),
});

function serialize(comment: any, viewerId: string, targetOwner: string) {
  const author = toPerson(comment.author);
  return {
    id: comment._id.toString(),
    text: comment.text,
    author,
    canDelete: !!viewerId && (author.id === viewerId || targetOwner === viewerId),
    createdAt: comment.createdAt.getTime(),
  };
}

/** Os comentários de uma camisa ou de uma publicação, conforme de quem é o endereço. */
export function commentsOn(kind: 'shirt' | 'post') {
  const router = Router({ mergeParams: true });
  router.use(openToRead);
  const target = (kind === 'shirt' ? Shirt : Post) as typeof Shirt;

  async function findVisible(id: string, viewer: Viewer) {
    const found = await target.findOne({ $and: [{ _id: id }, await visibleTo(viewer)] }, 'owner').lean();
    if (!found) throw notFound(kind === 'shirt' ? 'Camisa não encontrada.' : 'Publicação não encontrada.');
    return found;
  }

  router.get('/', async (req, res) => {
    const { targetId } = req.params as { targetId: string };
    const { owner } = await findVisible(targetId, req);
    const comments = await Comment.find({ [kind]: targetId, author: { $nin: await blockedIdsOf(req.userId) } }).sort({ _id: 1 }).populate('author', 'name avatar').lean();
    res.json({ comments: comments.map((c) => serialize(c, req.viewerId, owner.toString())) });
  });

  router.post('/', limiter({ minutes: 10, limit: 60, by: byUser }), async (req, res) => {
    const { targetId } = req.params as { targetId: string };
    const { text } = CommentBody.parse(req.body);
    const found = await findVisible(targetId, req);
    const comment = await Comment.create({ [kind]: targetId, author: req.userId, text });
    await target.updateOne({ _id: targetId }, { $inc: { commentCount: 1 } });
    await tellComment(req.userId, kind, found, comment._id);
    await comment.populate('author', 'name avatar');
    res.status(201).json({ comment: serialize(comment, req.userId, found.owner.toString()) });
  });

  /** Quem escreveu pode apagar; o dono da camisa ou da publicação também. */
  router.delete('/:commentId', async (req, res) => {
    const { targetId, commentId } = req.params as { targetId: string; commentId: string };
    const { owner } = await findVisible(targetId, req);
    const filter: QueryFilter<CommentDoc> = { _id: commentId, [kind]: targetId };
    if (owner.toString() !== req.userId) filter.author = req.userId;
    const { deletedCount } = await Comment.deleteOne(filter);
    if (!deletedCount) throw notFound('Comentário não encontrado.');
    await target.updateOne({ _id: targetId }, { $inc: { commentCount: -1 } });
    res.status(204).end();
  });
  return router;
}
