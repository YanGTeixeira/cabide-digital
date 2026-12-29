import { Schema, model, Types } from 'mongoose';

/** Quem bloqueou quem. Vale para os dois lados: nenhum vê o que é do outro. */
interface BlockDoc {
  by: Types.ObjectId;
  who: Types.ObjectId;
  createdAt: Date;
}

const BlockSchema = new Schema<BlockDoc>(
  {
    by: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    who: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);
BlockSchema.index({ by: 1, who: 1 }, { unique: true });

export const Block = model<BlockDoc>('Block', BlockSchema);

/** Todo mundo com quem há um bloqueio, de um lado ou do outro. */
export async function blockedIdsOf(userId: string): Promise<Types.ObjectId[]> {
  if (!userId) return []; // visitante sem conta
  const rows = await Block.find({ $or: [{ by: userId }, { who: userId }] }).lean();
  return rows.map((r) => (r.by.toString() === userId ? r.who : r.by));
}

export const isBlocked = async (a: string, b: string) =>
  !!a && !!(await Block.exists({ $or: [{ by: a, who: b }, { by: b, who: a }] }));
