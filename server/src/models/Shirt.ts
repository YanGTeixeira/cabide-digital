import { Schema, model, Document, Types } from 'mongoose';

export type ShirtStatus = 'colecao' | 'venda' | 'troca';

export interface ShirtDoc extends Document {
  _id: Types.ObjectId;
  owner: Types.ObjectId;
  name: string;
  year: number | null;
  team: string;
  size: string;
  type: string;
  garmentModel: string;
  condition: string;
  tags: string;
  details: string;
  status: ShirtStatus;
  price: string | null;
  front: string | null;
  back: string | null;
  gallery: string[];
  color: string | null;
  favorite: boolean; // toggle pessoal (conta pra XP/nível do dono)
  likedBy: Types.ObjectId[]; // curtidas sociais, usadas no feed
  commentCount: number;
  createdAt: Date;
}

const ShirtSchema = new Schema<ShirtDoc>(
  {
    owner: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    name: { type: String, required: true, trim: true },
    year: { type: Number, default: null },
    team: { type: String, default: '' },
    size: { type: String, default: '' },
    type: { type: String, default: 'Primeira camisa' },
    garmentModel: { type: String, default: 'Manga curta' },
    condition: { type: String, default: '' },
    tags: { type: String, default: '' },
    details: { type: String, default: '' },
    status: { type: String, enum: ['colecao', 'venda', 'troca'], default: 'colecao' },
    price: { type: String, default: null },
    front: { type: String, default: null },
    back: { type: String, default: null },
    gallery: { type: [String], default: [] },
    color: { type: String, default: null },
    favorite: { type: Boolean, default: false },
    likedBy: { type: [Schema.Types.ObjectId], ref: 'User', default: [] },
    commentCount: { type: Number, default: 0 },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

export const Shirt = model<ShirtDoc>('Shirt', ShirtSchema);
