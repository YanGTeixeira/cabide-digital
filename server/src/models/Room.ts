import { Schema, model, Types } from 'mongoose';
import { SHIRT_VISIBILITY, type ShirtDoc } from './Shirt.js';

export const ROOM_WALL = ['white', 'blue', 'green', 'burgundy', 'graphite'] as const;

/** Foto enviada pelo dono ou link de fora (vídeo, matéria, áudio). */
export interface RoomMedia {
  kind: 'photo' | 'link';
  url: string;
  caption: string;
}
/** Uma camisa na parede: a plaquinha (`text`) e o que se abre ao chegar perto dela. */
export interface RoomItem {
  shirt: Types.ObjectId;
  text: string;
  story: string;
  media: RoomMedia[];
  cup: boolean; // mostra ao lado a taça que o time ganhou naquele ano
}
/** Sala do museu de alguém: camisas escolhidas, na ordem da visita. */
export interface RoomDoc {
  _id: Types.ObjectId;
  owner: Types.ObjectId;
  name: string;
  text: string;
  wall: (typeof ROOM_WALL)[number];
  visibility: ShirtDoc['visibility'];
  items: RoomItem[];
  position: number; // ordem das salas no museu
  createdAt: Date;
}

export const MediaSchema = new Schema<RoomMedia>(
  { kind: { type: String, enum: ['photo', 'link'], required: true }, url: { type: String, required: true }, caption: { type: String, default: '' } },
  { _id: false }
);
const ItemSchema = new Schema<RoomItem>(
  {
    shirt: { type: Schema.Types.ObjectId, ref: 'Shirt', required: true },
    text: { type: String, default: '' },
    story: { type: String, default: '' },
    media: { type: [MediaSchema], default: [] },
    cup: { type: Boolean, default: true },
  },
  { _id: false }
);
const RoomSchema = new Schema<RoomDoc>(
  {
    owner: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    name: { type: String, required: true },
    text: { type: String, default: '' },
    wall: { type: String, enum: ROOM_WALL, default: 'white' },
    visibility: { type: String, enum: SHIRT_VISIBILITY, default: 'public' },
    items: { type: [ItemSchema], default: [] },
    position: { type: Number, default: 0 },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);
RoomSchema.index({ owner: 1, position: 1 });
RoomSchema.index({ 'items.shirt': 1 });

export const Room = model<RoomDoc>('Room', RoomSchema);

/** Fotos das histórias: são só da sala e saem do disco junto com ela. */
export const roomPhotos = (items: Pick<RoomItem, 'media'>[]) => items.flatMap((i) => (i.media ?? []).filter((m) => m.kind === 'photo').map((m) => m.url));
