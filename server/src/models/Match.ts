import { Schema, model, Types } from 'mongoose';
import { slug } from '../lib/text.js';
import { thumbUrl } from '../lib/storage.js';

export const SIDE = ['home', 'away'] as const;
export const PERIOD = ['first', 'second', 'extra1', 'extra2'] as const;
export const GOAL_KIND = ['goal', 'penalty', 'own'] as const;
export const CARD = ['yellow', 'red'] as const;

/** Com o tempo, o minuto conta desde o começo dele (36 do segundo tempo); sem, desde o começo do jogo (81). */
interface Moment {
  side: (typeof SIDE)[number];
  minute: number | null;
  added: number | null; // o 6 de 90+6
  period: (typeof PERIOD)[number] | null;
}
export interface Lineup {
  coach: string;
  players: { number: string; name: string; bench: boolean; captain: boolean }[];
}
/** A súmula: a parte do jogo que é história do clube. Só muda por proposta com fonte, aprovada por quem administra. */
export interface Sheet {
  phase: string;
  time: string; // HH:MM
  crowd: number | null; // público
  paid: number | null; // pagantes
  gate: string; // renda, na moeda da época
  referee: string;
  assistants: string[];
  // quanto foi só na prorrogação; esses gols já estão no placar do jogo
  extraHome: number | null;
  extraAway: number | null;
  penHome: number | null;
  penAway: number | null;
  home: Lineup;
  away: Lineup;
  /** Gol contra fica do lado de quem ganhou o gol. */
  goals: (Moment & { name: string; kind: (typeof GOAL_KIND)[number] })[];
  cards: (Moment & { name: string; color: (typeof CARD)[number] })[];
  subs: (Moment & { out: string; in: string })[];
}
/** O que a proposta guarda à parte, e a súmula publicada carrega junto. */
export interface PublishedSheet extends Sheet {
  text: string;
  source: string;
  photo: string | null;
  author: Types.ObjectId | null;
}

/** Um jogo de verdade. É de todos: várias pessoas ligam suas camisas ao mesmo. */
export interface MatchDoc {
  _id: Types.ObjectId;
  key: string; // mandante, visitante e data: evita o mesmo jogo duas vezes
  search: string; // o que a busca olha, sem acentos
  home: string;
  away: string;
  homeScore: number | null;
  awayScore: number | null;
  date: string; // AAAA, AAAA-MM ou AAAA-MM-DD
  competition: string;
  stadium: string;
  sheet?: PublishedSheet | null;
  createdBy: Types.ObjectId;
}

const MatchSchema = new Schema<MatchDoc>(
  {
    key: { type: String, required: true, unique: true },
    search: { type: String, default: '' },
    home: { type: String, required: true },
    away: { type: String, required: true },
    homeScore: { type: Number, default: null },
    awayScore: { type: Number, default: null },
    date: { type: String, required: true },
    competition: { type: String, default: '' },
    stadium: { type: String, default: '' },
    // quem confere o formato é a rota, antes de virar proposta
    sheet: { type: Schema.Types.Mixed, default: null },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

export const Match = model<MatchDoc>('Match', MatchSchema);

export const matchKey = (m: Pick<MatchDoc, 'home' | 'away' | 'date'>) => [slug(m.home), slug(m.away), m.date].join('|');

export const matchSearch = (m: Pick<MatchDoc, 'home' | 'away' | 'date' | 'competition' | 'stadium'>) =>
  [m.home, m.away, m.date, m.competition, m.stadium].map(slug).join(' ');

export const toMatch = (m: MatchDoc, viewerId: string) => ({
  id: m._id.toString(),
  home: m.home,
  away: m.away,
  homeScore: m.homeScore,
  awayScore: m.awayScore,
  date: m.date,
  competition: m.competition,
  stadium: m.stadium,
  hasSheet: !!m.sheet,
  canEdit: m.createdBy.toString() === viewerId,
});

export const toSheet = (s: Sheet & Partial<PublishedSheet>, own?: Pick<PublishedSheet, 'text' | 'source' | 'photo'>) => {
  const { author: _author, ...sheet } = { ...s, ...(own && { text: own.text, source: own.source, photo: own.photo }) };
  return { ...sheet, thumb: thumbUrl(sheet.photo ?? null) };
};

/** Os jogos com súmula de um time. A chave já tem os dois times sem acento, então vale para os jogos antigos. */
export const playedBy = (team: string) => ({ sheet: { $ne: null }, key: { $regex: `^(${team}\\||[^|]*\\|${team}\\|)` } });

/** Trocar o mando não pode deixar a súmula do lado errado. */
export function flipSheet<T extends Sheet>(s: T): T {
  const flip = <R extends Moment>(rows: R[]) => rows.map((r) => ({ ...r, side: r.side === 'home' ? ('away' as const) : ('home' as const) }));
  return { ...s, home: s.away, away: s.home, extraHome: s.extraAway, extraAway: s.extraHome, penHome: s.penAway, penAway: s.penHome, goals: flip(s.goals), cards: flip(s.cards), subs: flip(s.subs) };
}
