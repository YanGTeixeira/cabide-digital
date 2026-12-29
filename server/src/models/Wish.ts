import { Schema, model, Types } from 'mongoose';

/** Uma camisa que a pessoa procura. Fica fora de `shirts` pra não entrar em contagem, 3D nem salas. */
export interface WishDoc {
  _id: Types.ObjectId;
  owner: Types.ObjectId;
  team: string;
  year: number | null;
  type: string;
  size: string;
  note: string;
  priority: number; // 1 seria legal, 2 quero, 3 procuro muito
  maxPrice: number | null; // só o dono vê
  photo: string | null; // referência
  createdAt: Date;
}

const WishSchema = new Schema<WishDoc>(
  {
    owner: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    team: { type: String, required: true },
    year: { type: Number, default: null },
    type: { type: String, required: true },
    size: { type: String, default: '' },
    note: { type: String, default: '' },
    priority: { type: Number, default: 2 },
    maxPrice: { type: Number, default: null },
    photo: { type: String, default: null },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

export const Wish = model<WishDoc>('Wish', WishSchema);
