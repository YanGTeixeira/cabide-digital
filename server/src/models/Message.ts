import { Schema, model, Document, Types } from 'mongoose';

export interface MessageDoc extends Document {
  _id: Types.ObjectId;
  from: Types.ObjectId;
  to: Types.ObjectId;
  text: string; // vazio quando é só uma foto
  photo: string | null;
  read: boolean;
  createdAt: Date;
}

const MessageSchema = new Schema<MessageDoc>(
  {
    from: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    to: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    text: { type: String, default: '', maxlength: 2000 },
    photo: { type: String, default: null },
    read: { type: Boolean, default: false },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);
MessageSchema.index({ from: 1, to: 1, _id: -1 });
MessageSchema.index({ to: 1, read: 1 });

export const Message = model<MessageDoc>('Message', MessageSchema);
