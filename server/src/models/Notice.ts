import { Schema, model, Types } from 'mongoose';
import { DEAL_EVENT, type DealEvent } from './Deal.js';

/**
 * found   alguém tem uma camisa que eu procuro
 * wanted  alguém procura uma camisa que eu tenho
 * reply   alguém comentou depois de mim na mesma camisa ou publicação
 * friend  aceitaram o meu pedido (o pedido em si aparece em Amigos)
 * deal    uma negociação andou; `event` diz o quê
 */
export const NOTICE_KIND = ['found', 'wanted', 'like', 'comment', 'reply', 'friend', 'deal'] as const;

export interface NoticeDoc {
  _id: Types.ObjectId;
  key: string; // o mesmo acontecimento não avisa duas vezes
  to: Types.ObjectId;
  from: Types.ObjectId;
  kind: (typeof NOTICE_KIND)[number];
  shirt: Types.ObjectId | null;
  post: Types.ObjectId | null;
  wish: Types.ObjectId | null;
  comment: Types.ObjectId | null;
  deal: Types.ObjectId | null;
  event: DealEvent | null;
  read: boolean;
  createdAt: Date;
}

const NoticeSchema = new Schema<NoticeDoc>(
  {
    key: { type: String, required: true, unique: true },
    to: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    from: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    kind: { type: String, enum: NOTICE_KIND, required: true },
    shirt: { type: Schema.Types.ObjectId, ref: 'Shirt', default: null, index: true },
    post: { type: Schema.Types.ObjectId, ref: 'Post', default: null, index: true },
    wish: { type: Schema.Types.ObjectId, ref: 'Wish', default: null },
    comment: { type: Schema.Types.ObjectId, ref: 'Comment', default: null },
    deal: { type: Schema.Types.ObjectId, ref: 'Deal', default: null },
    event: { type: String, enum: [...DEAL_EVENT, null], default: null },
    read: { type: Boolean, default: false },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);
NoticeSchema.index({ to: 1, _id: -1 });
NoticeSchema.index({ createdAt: 1 }, { expireAfterSeconds: 180 * 86_400 });

export const Notice = model<NoticeDoc>('Notice', NoticeSchema);
