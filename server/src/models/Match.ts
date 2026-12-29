import { Schema, model, Types } from 'mongoose';
import { slug } from '../lib/text.js';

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
  canEdit: m.createdBy.toString() === viewerId,
});
