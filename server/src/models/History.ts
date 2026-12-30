import { Schema, model, Types } from 'mongoose';
import { thumbUrl } from '../lib/storage.js';
import { toPerson } from './User.js';
import type { Mention } from '../lib/mentions.js';
import { toMatch, toSheet, type MatchDoc, type Sheet } from './Match.js';

export const HISTORY_KIND = ['trophy', 'idol', 'crest', 'moment', 'stadium', 'coach', 'fact', 'match', 'archive', 'chapter'] as const;
/** O que é a peça do acervo. `edition` é a capa que o próprio site monta a partir da súmula, e nunca se passa por recorte de verdade. */
export const MEDIUM = ['newspaper', 'photo', 'document', 'edition'] as const;
/** Os dados da ficha do clube. `summary` é o resumo que abre a página: ele vai no texto. */
export const FACT_TOPIC = ['fullname', 'founded', 'city', 'colors', 'nickname', 'mascot', 'anthem', 'rival', 'summary'] as const;
export const TROPHY_LEVEL = ['international', 'national', 'regional', 'state', 'city', 'friendly'] as const;

/** Uma obra ou virada na vida de um estádio. Sem fonte própria, vale a do estádio. */
export interface Work {
  year: number;
  title: string;
  text: string;
  source: string;
}

/**
 * Um pedaço da história de um time: taça, ídolo, escudo, momento, estádio, técnico, dado da ficha ou peça do acervo. É de todos: qualquer pessoa propõe, com fonte,
 * e só aparece depois que um administrador aprova.
 */
export interface HistoryDoc {
  _id: Types.ObjectId;
  kind: (typeof HISTORY_KIND)[number];
  team: string;
  slug: string; // o time no endereço
  topic: (typeof FACT_TOPIC)[number] | null; // ficha: qual dado; o valor vai no nome
  name: string; // competição, ídolo, estádio, técnico, o que aconteceu, manchete
  medium: (typeof MEDIUM)[number] | null; // acervo: recorte de jornal, foto ou documento
  date: string; // acervo: quando saiu, como AAAA, AAAA-MM ou AAAA-MM-DD; o ano vai também em year
  outlet: string; // acervo: o jornal, ou de quem é a foto
  deck: string; // capa: a linha de apoio, embaixo da manchete
  aside: string; // capa: notas curtas, separadas por linha em branco; a primeira linha de cada uma é o título
  year: number | null;
  until: number | null; // ídolo, técnico e estádio: último ano no time
  decade: boolean; // escudo: só se sabe a década
  level: (typeof TROPHY_LEVEL)[number] | null;
  number: string;
  text: string;
  source: string;
  photo: string | null;
  match: Types.ObjectId | null; // taça e momento: o jogo que decidiu; acervo: o jogo de que fala; súmula: o jogo dela
  works: Work[]; // estádio: o que mudou nele, do mais antigo ao mais novo
  mentions: Mention[]; // os outros times citados, para o nome levar à página deles
  sheet: Sheet | null; // só na proposta de súmula; aprovada, ela passa para o jogo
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
    medium: { type: String, enum: [...MEDIUM, null], default: null },
    date: { type: String, default: '' },
    outlet: { type: String, default: '' },
    deck: { type: String, default: '' },
    aside: { type: String, default: '' },
    year: { type: Number, default: null },
    until: { type: Number, default: null },
    decade: { type: Boolean, default: false },
    level: { type: String, enum: [...TROPHY_LEVEL, null], default: null },
    number: { type: String, default: '' },
    text: { type: String, default: '' },
    source: { type: String, required: true },
    photo: { type: String, default: null },
    match: { type: Schema.Types.ObjectId, ref: 'Match', default: null },
    works: { type: [{ _id: false, year: Number, title: String, text: String, source: String }], default: [] },
    mentions: { type: [{ _id: false, text: String, slug: String }], default: [] },
    sheet: { type: Schema.Types.Mixed, default: null },
    status: { type: String, enum: ['pending', 'approved', 'refused'], default: 'pending' },
    replaces: { type: Schema.Types.ObjectId, ref: 'History', default: null },
    reason: { type: String, default: '' },
    author: { type: Schema.Types.ObjectId, ref: 'User', default: null, index: true },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);
HistorySchema.index({ slug: 1, status: 1, year: 1 });
HistorySchema.index({ match: 1, kind: 1 });

export const History = model<HistoryDoc>('History', HistorySchema);

export const toHistory = (h: HistoryDoc) => ({
  id: h._id.toString(),
  kind: h.kind,
  team: h.team,
  slug: h.slug,
  topic: h.topic ?? null,
  name: h.name,
  medium: h.medium ?? null,
  date: h.date ?? '',
  outlet: h.outlet ?? '',
  deck: h.deck ?? '',
  aside: h.aside ?? '',
  year: h.year,
  until: h.until,
  decade: h.decade,
  level: h.level,
  number: h.number,
  text: h.text,
  source: h.source,
  works: h.works ?? [],
  mentions: h.mentions ?? [],
  photo: h.photo,
  thumb: thumbUrl(h.photo),
  match: h.match ? String((h.match as any)._id ?? h.match) : null,
  status: h.status,
  replaces: h.replaces?.toString() ?? null,
  reason: h.reason,
  author: (h.author as any)?.name ? toPerson(h.author) : null,
});

/** Uma peça do acervo com o jogo de que ela fala. `match` precisa vir populado. */
export const toArchive = (h: HistoryDoc) => {
  const match = h.match as unknown as MatchDoc | null;
  // só a capa precisa da súmula: ela é feita dela
  return { ...toHistory(h), played: match?.home ? toMatch(match, '') : null, sheet: h.medium === 'edition' && match?.sheet ? toSheet(match.sheet) : null };
};

/** Uma proposta com o jogo dela, quando é súmula ou acervo. `match` precisa vir populado. */
export const toProposal = (h: HistoryDoc) => {
  const match = h.match as unknown as MatchDoc | null;
  const played = ['match', 'archive'].includes(h.kind) && match?.home ? toMatch(match, '') : null;
  return { ...toHistory(h), played, sheet: played && h.sheet ? toSheet(h.sheet, h) : null, sheetBefore: played && match?.sheet ? toSheet(match.sheet) : null };
};
