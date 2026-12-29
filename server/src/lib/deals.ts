import { randomInt } from 'node:crypto';
import type { HydratedDocument } from 'mongoose';
import { Deal, other, type DealDoc, type DealItem, type Round, type Seat } from '../models/Deal.js';
import { Image, discardImages } from '../models/Image.js';
import { Notice } from '../models/Notice.js';
import { Room, roomPhotos } from '../models/Room.js';
import { Shirt, allImages } from '../models/Shirt.js';
import { User, toPerson } from '../models/User.js';
import { thumbUrl } from './storage.js';

export type DealRow = HydratedDocument<DealDoc>;
const LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // sem as que se confundem escritas à mão
export const newCode = () => Array.from({ length: 5 }, () => LETTERS[randomInt(LETTERS.length)]).join('');

export const current = (d: Pick<DealDoc, 'rounds'>): Round => d.rounds[d.rounds.length - 1];
export const seatOf = (d: Pick<DealDoc, 'a'>, userId: string): Seat => (String((d.a as any)?._id ?? d.a) === userId ? 'a' : 'b');
const gives = (d: DealDoc, s: Seat) => current(d).items.some((i) => i.from === s);

/** O que cada lado pode fazer agora. É a única regra da ordem das etapas: a rota confere e a tela mostra. */
export function stepsOf(d: DealDoc, me: Seat) {
  const you = other(me);
  const on = d.status === 'accepted';
  const round = current(d);
  const [mine, yours] = [d.sides[me], d.sides[you]];
  const checked = (['a', 'b'] as const).every((s) => !gives(d, s) || d.sides[s].proofOk);
  const paid = !round.cashFrom || d.sides[round.cashFrom].paidOk;
  const moving = !!(mine.sentAt || yours.sentAt || d.sides.a.paidAt || d.sides.b.paidAt);
  return {
    answer: d.status === 'open' && d.turn === me,
    withdraw: (d.status === 'open' && d.turn !== me) || (on && !moving), // depois que algo saiu, só resolvendo o problema
    proof: on && gives(d, me) && !mine.proofOk,
    review: on && gives(d, you) && yours.proof.length > 0 && !yours.proofOk,
    pay: on && round.cashFrom === me && !mine.paidAt && checked,
    confirmPay: on && round.cashFrom === you && !!yours.paidAt && !yours.paidOk,
    send: on && gives(d, me) && !mine.sentAt && checked && paid,
    receive: on && gives(d, you) && !!yours.sentAt && !mine.receivedAt,
    problem: on && moving,
    solve: d.status === 'problem' && d.problem?.by === me,
    rate: d.status === 'done' && !mine.rating,
  };
}
export type Step = keyof ReturnType<typeof stepsOf>;
/** Etapas em que a negociação está parada esperando esta pessoa. */
export function waitsFor(d: DealDoc, me: Seat) {
  const s = stepsOf(d, me);
  return s.answer || (s.proof && !d.sides[me].proof.length) || s.review || s.pay || s.confirmPay || s.send || s.receive;
}
export function isComplete(d: DealDoc) {
  const { cashFrom } = current(d);
  return (['a', 'b'] as const).every((s) => !gives(d, s) || !!d.sides[other(s)].receivedAt) && (!cashFrom || d.sides[cashFrom].paidOk);
}

/** Reserva todas as camisas para esta negociação, ou nenhuma. */
export async function reserve(d: DealDoc) {
  for (const i of current(d).items) {
    const { modifiedCount } = await Shirt.updateOne({ _id: i.shirt, owner: d[i.from], deal: null }, { deal: d._id });
    if (!modifiedCount) {
      await release(d);
      return false;
    }
  }
  return true;
}
export const release = (d: Pick<DealDoc, '_id'>) => Shirt.updateMany({ deal: d._id }, { deal: null });

/** O endereço e as fotos de conferência só servem até o fim. */
export async function forgetPrivate(d: DealRow) {
  const photos = [...d.sides.a.proof, ...d.sides.b.proof];
  const blank = { 'sides.a.address': '', 'sides.b.address': '', 'sides.a.proof': [], 'sides.b.proof': [] };
  await Deal.updateOne({ _id: d._id }, blank);
  d.set(blank);
  await discardImages(photos);
}

/**
 * As camisas mudam de coleção, com ficha, fotos, 3D, curtidas e comentários. O que era só do antigo dono
 * (quanto pagou, recibos, de quem veio, etiquetas) não vai junto. Pode rodar de novo se cair no meio.
 */
export async function settle(d: DealRow) {
  const { items, cash } = current(d);
  const names = new Map((await User.find({ _id: { $in: [d.a, d.b] } }, 'name').lean()).map((u) => [String(u._id), u.name]));
  const swap = items.some((i) => i.from === 'a') && items.some((i) => i.from === 'b');
  for (const i of items) {
    const [from, to] = [d[i.from], d[other(i.from)]];
    const shirt = await Shirt.findOne({ _id: i.shirt, deal: d._id });
    if (!shirt) continue;
    const receipts = [...shirt.receipts];
    const hung = (await Room.find({ 'items.shirt': shirt._id }, 'items').lean()).flatMap((r) => r.items.filter((x) => x.shirt.equals(shirt._id)));
    await Room.updateMany({ 'items.shirt': shirt._id }, { $pull: { items: { shirt: shirt._id } } });
    await Notice.deleteMany({ shirt: shirt._id });
    shirt.set({
      owner: to, status: 'colecao', visibility: 'private', price: null, worth: null, receipts: [], tags: '', favorite: false, shareable: false,
      paid: !swap && items.length === 1 ? cash || null : null,
      provenance: { from: names.get(String(from)) ?? '', how: swap ? 'Troca' : 'Compra', date: new Date().toISOString().slice(0, 10), notes: '' },
      privacy: { provenance: 'private', value: 'private', certificates: 'private' },
    });
    await Image.updateMany({ url: { $in: allImages(shirt) } }, { owner: to });
    await discardImages([...receipts, ...roomPhotos(hung)]);
    // por último: enquanto a reserva existir, dá para continuar de onde parou
    shirt.set({ deal: null });
    await shirt.save();
  }
  await forgetPrivate(d);
  await Deal.updateOne({ _id: d._id }, { settled: true });
}

const toItem = (i: DealItem) => ({ id: String(i.shirt), name: i.name, team: i.team, year: i.year, size: i.size, thumb: thumbUrl(i.front) });
function toRound(r: Round, me: Seat) {
  return {
    mine: r.by === me,
    give: r.items.filter((i) => i.from === me).map(toItem),
    get: r.items.filter((i) => i.from !== me).map(toItem),
    cash: r.cash,
    cashFrom: r.cashFrom && (r.cashFrom === me ? ('me' as const) : ('them' as const)),
    note: r.note,
    at: r.at.getTime(),
  };
}

/** Precisa de `a` e `b` com populate. */
export function toCard(d: DealDoc, userId: string) {
  const me = seatOf(d, userId);
  return { id: String(d._id), with: toPerson(d[other(me)]), status: d.status, waiting: !!waitsFor(d, me), offer: toRound(current(d), me), updatedAt: d.updatedAt.getTime() };
}
export function toDeal(d: DealDoc, userId: string) {
  const me = seatOf(d, userId);
  const side = (s: Seat) => {
    const { address, proof, proofOk, proofNote, paidAt, paidOk, sentAt, tracking, receivedAt, rating } = d.sides[s];
    return { address, proof, proofOk, proofNote, paidAt: paidAt?.getTime() ?? null, paidOk, sentAt: sentAt?.getTime() ?? null, tracking, receivedAt: receivedAt?.getTime() ?? null, rating: rating && { good: rating.good, text: rating.text } };
  };
  return {
    ...toCard(d, userId),
    code: d.code,
    rounds: d.rounds.map((r) => toRound(r, me)),
    me: side(me),
    them: side(other(me)),
    steps: stepsOf(d, me),
    problem: d.problem && { mine: d.problem.by === me, text: d.problem.text },
  };
}

/** Quantas negociações a pessoa terminou e o que disseram dela. */
export async function reputationOf(userId: string) {
  const deals = await Deal.find({ status: 'done', $or: [{ a: userId }, { b: userId }] }, 'a sides.a.rating sides.b.rating').lean();
  const ratings = deals.map((d) => d.sides[other(seatOf(d, userId))].rating).filter((r) => r);
  return { deals: deals.length, ratings: ratings.length, good: ratings.filter((r) => r!.good).length };
}
