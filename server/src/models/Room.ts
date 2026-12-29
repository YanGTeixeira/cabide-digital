import { Schema, model, Types } from 'mongoose';
import { SHIRT_VISIBILITY, type ShirtDoc } from './Shirt.js';

export const ROOM_WALL = ['white', 'blue', 'green', 'burgundy', 'graphite'] as const;

/** Uma camisa na parede, com o texto da plaquinha. */
export interface RoomItem {
  shirt: Types.ObjectId;
  text: string;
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

const RoomSchema = new Schema<RoomDoc>(
  {
    owner: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    name: { type: String, required: true },
    text: { type: String, default: '' },
    wall: { type: String, enum: ROOM_WALL, default: 'white' },
    visibility: { type: String, enum: SHIRT_VISIBILITY, default: 'public' },
    items: { type: [new Schema<RoomItem>({ shirt: { type: Schema.Types.ObjectId, ref: 'Shirt', required: true }, text: { type: String, default: '' } }, { _id: false })], default: [] },
    position: { type: Number, default: 0 },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);
RoomSchema.index({ owner: 1, position: 1 });
RoomSchema.index({ 'items.shirt': 1 });

export const Room = model<RoomDoc>('Room', RoomSchema);
