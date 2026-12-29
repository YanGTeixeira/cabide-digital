import { Schema, model, Types } from 'mongoose';

/**
 * open       proposta na mesa; responde quem está em `turn`
 * accepted   combinado: conferência, pagamento, envio e recebimento
 * problem    alguém avisou que algo deu errado; nada anda até resolver
 * done       tudo recebido, e as camisas mudaram de coleção
 */
export const DEAL_STATUS = ['open', 'accepted', 'problem', 'done', 'refused', 'cancelled'] as const;
export const DEAL_EVENT = ['offer', 'counter', 'accepted', 'refused', 'cancelled', 'proof', 'proofOk', 'proofRetry', 'paid', 'paidOk', 'sent', 'done', 'problem', 'solved'] as const;
export type DealEvent = (typeof DEAL_EVENT)[number];

/** `a` é quem fez a primeira proposta, `b` é quem recebeu. */
export type Seat = 'a' | 'b';
/** Como a camisa era na hora da proposta: ela pode mudar de nome, de dono ou sumir depois. */
export interface DealItem {
  shirt: Types.ObjectId;
  from: Seat;
  name: string;
  team: string;
  year: number | null;
  size: string;
  front: string | null;
}
export interface Round {
  by: Seat;
  items: DealItem[];
  cash: number;
  cashFrom: Seat | null;
  note: string;
  at: Date;
}
export interface SideState {
  address: string; // para onde mandar; só o outro lado vê, e some no fim
  proof: string[]; // fotos de agora, com o código da negociação
  proofOk: boolean;
  proofNote: string; // por que o outro lado pediu outra foto
  paidAt: Date | null;
  paidOk: boolean;
  sentAt: Date | null;
  tracking: string;
  receivedAt: Date | null;
  rating: { good: boolean; text: string } | null;
}
export interface DealDoc {
  _id: Types.ObjectId;
  a: Types.ObjectId;
  b: Types.ObjectId;
  code: string;
  status: (typeof DEAL_STATUS)[number];
  turn: Seat;
  rounds: Round[]; // a última é a que vale
  sides: { a: SideState; b: SideState };
  problem: { by: Seat; text: string } | null;
  settled: boolean; // as camisas já trocaram de dono
  updatedAt: Date;
  createdAt: Date;
}

const seat = { type: String, enum: ['a', 'b'] };
const text = { type: String, default: '' };
const date = { type: Date, default: null };
const flag = { type: Boolean, default: false };
const ItemSchema = new Schema<DealItem>(
  { shirt: { type: Schema.Types.ObjectId, ref: 'Shirt', required: true }, from: { ...seat, required: true }, name: text, team: text, year: { type: Number, default: null }, size: text, front: { type: String, default: null } },
  { _id: false }
);
const RoundSchema = new Schema<Round>(
  { by: { ...seat, required: true }, items: { type: [ItemSchema], default: [] }, cash: { type: Number, default: 0 }, cashFrom: { ...seat, enum: ['a', 'b', null], default: null }, note: text, at: { type: Date, required: true } },
  { _id: false }
);
const SideSchema = new Schema<SideState>(
  {
    address: text, proof: { type: [String], default: [] }, proofOk: flag, proofNote: text, paidAt: date, paidOk: flag, sentAt: date, tracking: text, receivedAt: date,
    rating: { type: new Schema({ good: { type: Boolean, required: true }, text }, { _id: false }), default: null },
  },
  { _id: false }
);
const DealSchema = new Schema<DealDoc>(
  {
    a: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    b: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    code: { type: String, required: true },
    status: { type: String, enum: DEAL_STATUS, default: 'open' },
    turn: { ...seat, required: true },
    rounds: { type: [RoundSchema], required: true },
    sides: { a: { type: SideSchema, default: () => ({}) }, b: { type: SideSchema, default: () => ({}) } },
    problem: { type: new Schema({ by: seat, text }, { _id: false }), default: null },
    settled: flag,
  },
  // dois cliques ao mesmo tempo: o segundo é recusado em vez de passar por cima
  { timestamps: true, optimisticConcurrency: true }
);
DealSchema.index({ a: 1, updatedAt: -1 });
DealSchema.index({ b: 1, updatedAt: -1 });

export const Deal = model<DealDoc>('Deal', DealSchema);
export const other = (s: Seat): Seat => (s === 'a' ? 'b' : 'a');
