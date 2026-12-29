import { Schema, model, Types } from 'mongoose';
import { thumbUrl } from '../lib/storage.js';
import { toPerson } from './User.js';

export const HISTORY_KIND = ['trophy', 'idol', 'crest', 'moment', 'stadium', 'coach', 'fact'] as const;
/** Os dados da ficha do clube. */
export const FACT_TOPIC = ['fullname', 'founded', 'city', 'colors', 'nickname', 'mascot', 'anthem', 'rival'] as const;
export const TROPHY_LEVEL = ['national', 'regional', 'state', 'city', 'friendly'] as const;

/**
 * Um pedaço da história de um time: taça, ídolo, escudo, momento, estádio, técnico ou dado da ficha. É de todos: qualquer pessoa propõe, com fonte,
 * e só aparece depois que um administrador aprova.
 */
export interface HistoryDoc {
  _id: Types.ObjectId;
  kind: (typeof HISTORY_KIND)[number];
  team: string;
  slug: string; // o time no endereço
  topic: (typeof FACT_TOPIC)[number] | null; // ficha: qual dado; o valor vai no nome
  name: string; // competição, ídolo, estádio, técnico, o que aconteceu
  year: number | null;
  until: number | null; // ídolo, técnico e estádio: último ano no time
  decade: boolean; // escudo: só se sabe a década
  level: (typeof TROPHY_LEVEL)[number] | null;
  number: string;
  text: string;
  source: string;
  photo: string | null;
  status: 'pending' | 'approved' | 'refused';
  replaces: Types.ObjectId | null; // correção de um que já está na página
  reason: string; // por que não entrou
  author: Types.ObjectId | null;
  createdAt: Date;
}

const HistorySchema = new Schema<HistoryDoc>(
  {
    kind: { type: String, enum: HISTORY_KIND, required: true },
    team: { type: String, required: true },
    slug: { type: String, required: true },
    topic: { type: String, enum: [...FACT_TOPIC, null], default: null },
    name: { type: String, default: '' },
    year: { type: Number, default: null },
    until: { type: Number, default: null },
    decade: { type: Boolean, default: false },
    level: { type: String, enum: [...TROPHY_LEVEL, null], default: null },
    number: { type: String, default: '' },
    text: { type: String, default: '' },
    source: { type: String, required: true },
    photo: { type: String, default: null },
    status: { type: String, enum: ['pending', 'approved', 'refused'], default: 'pending' },
    replaces: { type: Schema.Types.ObjectId, ref: 'History', default: null },
    reason: { type: String, default: '' },
    author: { type: Schema.Types.ObjectId, ref: 'User', default: null, index: true },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);
HistorySchema.index({ slug: 1, status: 1, year: 1 });

export const History = model<HistoryDoc>('History', HistorySchema);

export const toHistory = (h: HistoryDoc) => ({
  id: h._id.toString(),
  kind: h.kind,
  team: h.team,
  slug: h.slug,
  topic: h.topic ?? null,
  name: h.name,
  year: h.year,
  until: h.until,
  decade: h.decade,
  level: h.level,
  number: h.number,
  text: h.text,
  source: h.source,
  photo: h.photo,
  thumb: thumbUrl(h.photo),
  status: h.status,
  replaces: h.replaces?.toString() ?? null,
  reason: h.reason,
  author: (h.author as any)?.name ? toPerson(h.author) : null,
});
