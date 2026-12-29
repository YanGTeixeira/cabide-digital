import type { Types } from 'mongoose';
import { Comment } from '../models/Comment.js';
import type { Viewer } from '../models/Friendship.js';
import { discardImages } from '../models/Image.js';
import { Notice } from '../models/Notice.js';
import { Post, type PostDoc } from '../models/Post.js';
import { SUMMARY_PROJECTION, Shirt, toSummary, visibleTo } from '../models/Shirt.js';
import { toPerson } from '../models/User.js';
import { thumbUrl } from './storage.js';

/** Publicações prontas para a tela (com `owner` já populado). A camisa só vai junto se quem olha pode vê-la. */
export async function toPosts(rows: PostDoc[], viewer: Viewer & { viewerId: string }) {
  const ids = rows.map((p) => p.shirt).filter((id) => id);
  const shirts = ids.length ? await Shirt.find({ $and: [{ _id: { $in: ids } }, await visibleTo(viewer)] }, SUMMARY_PROJECTION).lean() : [];
  const byId = new Map(shirts.map((s) => [s._id.toString(), toSummary(s, viewer.viewerId)]));
  return rows.map((p) => {
    const owner = toPerson(p.owner);
    return {
      id: p._id.toString(),
      owner,
      isMine: !!viewer.viewerId && owner.id === viewer.viewerId,
      visibility: p.visibility,
      text: p.text,
      photos: p.photos.map((url) => ({ url, thumb: thumbUrl(url) })),
      shirt: byId.get(String(p.shirt)) ?? null,
      likeCount: p.likedBy.length,
      likedByMe: p.likedBy.some((id) => id.toString() === viewer.viewerId),
      commentCount: p.commentCount,
      createdAt: p.createdAt.getTime(),
    };
  });
}

/** Apaga publicações com tudo que pende delas. */
export async function removePosts(filter: { _id: string | Types.ObjectId; owner: string } | { owner: string }) {
  const posts = await Post.find(filter, 'photos').lean();
  if (!posts.length) return 0;
  const ids = posts.map((p) => p._id);
  await Post.deleteMany({ _id: { $in: ids } });
  await Comment.deleteMany({ post: { $in: ids } });
  await Notice.deleteMany({ post: { $in: ids } });
  await discardImages(posts.flatMap((p) => p.photos));
  return posts.length;
}
