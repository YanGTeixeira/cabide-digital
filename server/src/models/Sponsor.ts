import { Schema, model, Types } from 'mongoose';
import { MediaSchema, type RoomMedia } from './Room.js';

/**
 * A história de um patrocinador, contada por um colecionador no museu dele.
 * As camisas não apontam pra cá: a ligação é o nome escrito na ficha (`sponsors`), que pode existir sem história.
 */
export interface SponsorDoc {
  _id: Types.ObjectId;
  owner: Types.ObjectId;
  slug: string; // nome sem acento, igual ao endereço
  name: string;
  text: string; // em poucas palavras
  story: string;
  media: RoomMedia[];
  createdAt: Date;
}

const SponsorSchema = new Schema<SponsorDoc>(
  {
    owner: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    slug: { type: String, required: true },
    name: { type: String, required: true },
    text: { type: String, default: '' },
    story: { type: String, default: '' },
    media: { type: [MediaSchema], default: [] },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);
SponsorSchema.index({ owner: 1, slug: 1 }, { unique: true });

export const Sponsor = model<SponsorDoc>('Sponsor', SponsorSchema);
