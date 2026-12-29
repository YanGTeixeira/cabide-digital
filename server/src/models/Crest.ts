import { Schema, model, Types } from 'mongoose';

/** Um escudo que o time já usou, no museu de um colecionador. Vale até o próximo do mesmo time. */
export interface CrestDoc {
  _id: Types.ObjectId;
  owner: Types.ObjectId;
  team: string;
  year: number; // quando passou a ser usado
  decade: boolean; // só se sabe a década
  text: string;
  source: string; // de onde veio a imagem ou a história
  photo: string;
}

const CrestSchema = new Schema<CrestDoc>({
  owner: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  team: { type: String, required: true },
  year: { type: Number, required: true },
  decade: { type: Boolean, default: false },
  text: { type: String, default: '' },
  source: { type: String, default: '' },
  photo: { type: String, required: true },
});

export const Crest = model<CrestDoc>('Crest', CrestSchema);
