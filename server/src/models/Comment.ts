import { Schema, model, Document, Types } from 'mongoose';

export interface CommentDoc extends Document {
  _id: Types.ObjectId;
  /** O que foi comentado: uma camisa ou uma publicação. */
  shirt: Types.ObjectId | null;
  post: Types.ObjectId | null;
  author: Types.ObjectId;
  text: string;
  createdAt: Date;
}

const CommentSchema = new Schema<CommentDoc>(
  {
    shirt: { type: Schema.Types.ObjectId, ref: 'Shirt', default: null, index: true },
    post: { type: Schema.Types.ObjectId, ref: 'Post', default: null, index: true },
    author: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    text: { type: String, required: true, maxlength: 500 },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

export const Comment = model<CommentDoc>('Comment', CommentSchema);
