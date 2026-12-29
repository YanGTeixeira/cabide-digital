import { Types } from 'mongoose';
import { Block } from '../models/Block.js';
import { Comment } from '../models/Comment.js';
import { Deal } from '../models/Deal.js';
import { Friendship } from '../models/Friendship.js';
import { History } from '../models/History.js';
import { Image, discardImages } from '../models/Image.js';
import { Match } from '../models/Match.js';
import { Message } from '../models/Message.js';
import { Notice } from '../models/Notice.js';
import { Post } from '../models/Post.js';
import { Report } from '../models/Report.js';
import { Room } from '../models/Room.js';
import { Shirt } from '../models/Shirt.js';
import { Sponsor } from '../models/Sponsor.js';
import { User } from '../models/User.js';
import { Wish } from '../models/Wish.js';
import { forgetPrivate, release } from './deals.js';
import { removeModel3d } from './model3d.js';
import { removePosts } from './posts.js';

/** Apaga a conta e tudo que é dela. Os jogos ficam: são de todos e não dizem quem cadastrou. */
export async function deleteAccount(userId: string) {
  // primeiro a conta: os logins param de valer e nada novo entra no meio
  await User.deleteOne({ _id: userId });
  const shirts = (await Shirt.find({ owner: userId }, '_id').lean()).map((s) => s._id);
  await Room.deleteMany({ owner: userId });
  await Sponsor.deleteMany({ owner: userId });
  await Wish.deleteMany({ owner: userId });
  await Block.deleteMany({ $or: [{ by: userId }, { who: userId }] });
  await Report.deleteMany({ $or: [{ by: userId }, { about: userId }] });
  // o que ela contou dos times e foi aprovado é de todos: fica, sem o nome e com a foto
  await History.deleteMany({ author: userId, status: { $ne: 'approved' } });
  await History.updateMany({ author: userId }, { author: null });
  await Match.updateMany({ 'sheet.author': new Types.ObjectId(userId) }, { 'sheet.author': null });
  const shared = [...(await History.distinct('photo', { photo: { $ne: null } })), ...(await Match.distinct('sheet.photo', { 'sheet.photo': { $ne: null } }))];
  await Shirt.deleteMany({ owner: userId });
  await removePosts({ owner: userId });
  await Comment.deleteMany({ shirt: { $in: shirts } });
  const countBy = (field: 'shirt' | 'post') =>
    Comment.aggregate<{ _id: Types.ObjectId; n: number }>([{ $match: { author: new Types.ObjectId(userId), [field]: { $ne: null } } }, { $group: { _id: `$${field}`, n: { $sum: 1 } } }]);
  const [onShirts, onPosts] = [await countBy('shirt'), await countBy('post')];
  await Comment.deleteMany({ author: userId });
  for (const { _id, n } of onShirts) await Shirt.updateOne({ _id }, { $inc: { commentCount: -n } });
  for (const { _id, n } of onPosts) await Post.updateOne({ _id }, { $inc: { commentCount: -n } });
  await Post.updateMany({ likedBy: userId }, { $pull: { likedBy: userId } });
  await Shirt.updateMany({ likedBy: userId }, { $pull: { likedBy: userId } });
  await Friendship.deleteMany({ $or: [{ requester: userId }, { recipient: userId }] });
  // a outra pessoa continua com o histórico; o que estava em andamento acaba e solta as camisas dela
  const open = await Deal.find({ status: { $in: ['open', 'accepted', 'problem'] }, $or: [{ a: userId }, { b: userId }] });
  for (const deal of open) {
    deal.status = 'cancelled';
    await deal.save();
    await forgetPrivate(deal);
    await release(deal);
  }
  await Notice.deleteMany({ $or: [{ from: userId }, { to: userId }, { shirt: { $in: shirts } }] });
  // as conversas somem inteiras, com as fotos que a outra pessoa mandou nelas
  await discardImages((await Message.find({ to: userId, photo: { $ne: null } }, 'photo').lean()).map((m) => m.photo!));
  await Message.deleteMany({ $or: [{ from: userId }, { to: userId }] });
  await discardImages((await Image.find({ owner: userId, url: { $nin: shared } }, 'url').lean()).map((i) => i.url));
  for (const id of shirts) await removeModel3d(id.toString());
}
