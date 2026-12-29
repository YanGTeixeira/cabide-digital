import { Schema, model, Types } from 'mongoose';

/** O que alguém conta para a comunidade: texto, fotos e, se quiser, uma camisa da coleção. */
export interface PostDoc {
  _id: Types.ObjectId;
  owner: Types.ObjectId;
  visibility: 'public' | 'friends' | 'private'; // privada não existe aqui; o tipo é o mesmo de camisas e salas
  text: string;
  photos: string[];
  shirt: Types.ObjectId | null;
  likedBy: Types.ObjectId[];
  commentCount: number;
  createdAt: Date;
}

const PostSchema = new Schema<PostDoc>(
  {
    owner: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    visibility: { type: String, enum: ['public', 'friends'], default: 'public' },
    text: { type: String, default: '', maxlength: 2000 },
    photos: { type: [String], default: [] },
    shirt: { type: Schema.Types.ObjectId, ref: 'Shirt', default: null },
    likedBy: { type: [{ type: Schema.Types.ObjectId, ref: 'User' }], default: [] },
    commentCount: { type: Number, default: 0 },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);
PostSchema.index({ owner: 1, _id: -1 });

export const Post = model<PostDoc>('Post', PostSchema);
