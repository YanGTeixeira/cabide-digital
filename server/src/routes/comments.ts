import { Router } from 'express';
import { Comment } from '../models/Comment.js';
import { Shirt } from '../models/Shirt.js';
import { requireAuth, type AuthedRequest } from '../middleware/auth.js';

export const commentsRouter = Router({ mergeParams: true });
commentsRouter.use(requireAuth);

function serialize(comment: any, viewerId?: string) {
  const author = comment.author as any;
  return {
    id: comment._id.toString(),
    text: comment.text,
    authorId: author._id.toString(),
    authorName: author.name,
    authorAvatar: author.avatar,
    isMine: viewerId ? author._id.toString() === viewerId : false,
    createdAt: comment.createdAt.getTime(),
  };
}

commentsRouter.get('/', async (req: AuthedRequest, res) => {
  const { shirtId } = req.params;
  const comments = await Comment.find({ shirt: shirtId }).sort({ createdAt: 1 }).populate('author', 'name avatar');
  res.json({ comments: comments.map((c) => serialize(c, req.userId)) });
});

commentsRouter.post('/', async (req: AuthedRequest, res) => {
  const { shirtId } = req.params;
  const text = String(req.body?.text || '').trim();
  if (!text) {
    res.status(400).json({ error: 'Escreve alguma coisa antes de enviar.' });
    return;
  }
  if (text.length > 500) {
    res.status(400).json({ error: 'Comentário muito longo (máx. 500 caracteres).' });
    return;
  }
  const shirt = await Shirt.findById(shirtId);
  if (!shirt) {
    res.status(404).json({ error: 'Post não encontrado.' });
    return;
  }
  const comment = await Comment.create({ shirt: shirtId, author: req.userId, text });
  shirt.commentCount = (shirt.commentCount || 0) + 1;
  await shirt.save();
  await comment.populate('author', 'name avatar');
  res.status(201).json({ comment: serialize(comment, req.userId), commentCount: shirt.commentCount });
});

commentsRouter.delete('/:commentId', async (req: AuthedRequest, res) => {
  const { shirtId, commentId } = req.params;
  const comment = await Comment.findOne({ _id: commentId, shirt: shirtId, author: req.userId });
  if (!comment) {
    res.status(404).json({ error: 'Comentário não encontrado.' });
    return;
  }
  await comment.deleteOne();
  const shirt = await Shirt.findById(shirtId);
  if (shirt) {
    shirt.commentCount = Math.max(0, (shirt.commentCount || 0) - 1);
    await shirt.save();
  }
  res.json({ commentCount: shirt?.commentCount ?? 0 });
});
