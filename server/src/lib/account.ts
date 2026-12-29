import { Types } from 'mongoose';
import { Comment } from '../models/Comment.js';
import { Crest } from '../models/Crest.js';
import { Friendship } from '../models/Friendship.js';
import { Image, discardImages } from '../models/Image.js';
import { Message } from '../models/Message.js';
import { Room } from '../models/Room.js';
import { Shirt } from '../models/Shirt.js';
import { Sponsor } from '../models/Sponsor.js';
import { User } from '../models/User.js';
import { Wish } from '../models/Wish.js';
import { removeModel3d } from './model3d.js';

/** Apaga a conta e tudo que é dela. Os jogos ficam: são de todos e não dizem quem cadastrou. */
export async function deleteAccount(userId: string) {
  // primeiro a conta: os logins param de valer e nada novo entra no meio
  await User.deleteOne({ _id: userId });
  const shirts = (await Shirt.find({ owner: userId }, '_id').lean()).map((s) => s._id);
  await Room.deleteMany({ owner: userId });
  await Sponsor.deleteMany({ owner: userId });
  await Wish.deleteMany({ owner: userId });
  await Crest.deleteMany({ owner: userId });
  await Shirt.deleteMany({ owner: userId });
  await Comment.deleteMany({ shirt: { $in: shirts } });
  const left = await Comment.aggregate<{ _id: Types.ObjectId; n: number }>([{ $match: { author: new Types.ObjectId(userId) } }, { $group: { _id: '$shirt', n: { $sum: 1 } } }]);
  await Comment.deleteMany({ author: userId });
  for (const { _id, n } of left) await Shirt.updateOne({ _id }, { $inc: { commentCount: -n } });
  await Shirt.updateMany({ likedBy: userId }, { $pull: { likedBy: userId } });
  await Friendship.deleteMany({ $or: [{ requester: userId }, { recipient: userId }] });
  await Message.deleteMany({ $or: [{ from: userId }, { to: userId }] });
  await discardImages((await Image.find({ owner: userId }, 'url').lean()).map((i) => i.url));
  for (const id of shirts) await removeModel3d(id.toString());
}
