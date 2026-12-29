import { Schema, model, Types } from 'mongoose';

interface FriendshipDoc {
  pair: string; // ids ordenados, garante uma única relação por dupla
  requester: Types.ObjectId;
  recipient: Types.ObjectId;
  accepted: boolean;
  createdAt: Date;
}

const FriendshipSchema = new Schema<FriendshipDoc>(
  {
    pair: { type: String, required: true, unique: true },
    requester: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    recipient: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    accepted: { type: Boolean, default: false },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

export const Friendship = model<FriendshipDoc>('Friendship', FriendshipSchema);

export const pairKey = (a: string, b: string) => [a, b].sort().join(':');

export async function friendIdsOf(userId: string): Promise<Types.ObjectId[]> {
  if (!userId) return []; // visitante sem conta
  const rows = await Friendship.find({ accepted: true, $or: [{ requester: userId }, { recipient: userId }] }).lean();
  return rows.map((r) => (r.requester.toString() === userId ? r.recipient : r.requester));
}

/** Quem lê: a requisição serve, porque já traz os dois campos. */
export type Viewer = { userId: string; viewAs: 'public' | 'friends' | null };

export type Relationship = 'self' | 'none' | 'friends' | 'outgoing' | 'incoming';

export async function relationshipBetween(viewer: string, other: string): Promise<Relationship> {
  if (!viewer) return 'none';
  if (viewer === other) return 'self';
  const row = await Friendship.findOne({ pair: pairKey(viewer, other) }).lean();
  if (!row) return 'none';
  if (row.accepted) return 'friends';
  return row.requester.toString() === viewer ? 'outgoing' : 'incoming';
}

/** O mesmo, respeitando o "ver como visitante" nas coisas da própria pessoa. */
export const relationshipFor = async ({ userId, viewAs }: Viewer, other: string): Promise<Relationship> =>
  viewAs && userId === other ? (viewAs === 'friends' ? 'friends' : 'none') : relationshipBetween(userId, other);
