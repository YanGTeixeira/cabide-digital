import { Router, type Request } from 'express';
import { Types } from 'mongoose';
import { z } from 'zod';
import { isBlocked } from '../models/Block.js';
import { Deal, other, type DealDoc, type DealEvent, type DealItem, type Seat } from '../models/Deal.js';
import { assertFreshImages, attachImages, discardImages } from '../models/Image.js';
import { Shirt, visibleTo } from '../models/Shirt.js';
import { User } from '../models/User.js';
import { requireAuth } from '../middleware/auth.js';
import { current, forgetPrivate, isComplete, newCode, release, reserve, seatOf, settle, stepsOf, toCard, toDeal, waitsFor, type DealRow, type Step } from '../lib/deals.js';
import { HttpError, badRequest, notFound } from '../lib/errors.js';
import { byUser, limiter } from '../lib/limits.js';
import { tellDeal } from '../lib/notices.js';
import { text } from '../lib/text.js';

export const dealsRouter = Router();
dealsRouter.use(requireAuth);

const PEOPLE = 'name avatar';
const MAX_OPEN = 50;
const idList = z.array(z.string().regex(/^[0-9a-f]{24}$/i, 'Camisa inválida.')).max(10, 'São no máximo 10 camisas de cada lado.').default([]).transform((l) => [...new Set(l)]);
const Offer = z
  .object({
    give: idList,
    get: idList,
    cash: z.number().min(0, 'Valor inválido.').max(1_000_000, 'Valor inválido.').default(0).transform((v) => Math.round(v * 100) / 100),
    cashFrom: z.enum(['me', 'them']).default('me'),
    note: text(500).default(''),
  })
  .refine((o) => o.give.length + o.get.length > 0, 'Escolha pelo menos uma camisa.')
  .refine((o) => (o.give.length || (o.cash && o.cashFrom === 'me')) && (o.get.length || (o.cash && o.cashFrom === 'them')), 'Cada lado precisa oferecer alguma coisa: uma camisa ou um valor.');

const mine = (req: Request) => ({ $or: [{ a: req.userId }, { b: req.userId }] });
async function load(req: Request) {
  const deal = await Deal.findOne({ _id: req.params.id, ...mine(req) });
  if (!deal) throw notFound('Negociação não encontrada.');
  return deal;
}
const conflict = () => new HttpError(409, 'deal_changed', 'Esta negociação mudou agora há pouco. Confira e tente de novo.');
const save = (deal: DealRow) =>
  deal.save().catch((err) => {
    throw err?.name === 'VersionError' ? conflict() : err;
  });
async function view(deal: DealRow, userId: string) {
  return { deal: toDeal((await deal.populate('a b', PEOPLE)) as unknown as DealDoc, userId) };
}

/** Monta as bandejas. De outra pessoa, só entra o que ela pôs à venda ou para troca, ou o que já estava na mesa. */
async function itemsFor(req: Request, offer: z.infer<typeof Offer>, me: Seat, them: string, before: DealItem[] = []): Promise<DealItem[]> {
  const fields = 'name team year size front status deal';
  const [own, theirs] = await Promise.all([
    Shirt.find({ _id: { $in: offer.give }, owner: req.userId }, fields).lean(),
    Shirt.find({ $and: [{ _id: { $in: offer.get }, owner: them }, { $or: [{ _id: { $in: before.map((i) => i.shirt) } }, { $and: [{ status: { $ne: 'colecao' } }, await visibleTo({ userId: req.userId, viewAs: null })] }] }] }, fields).lean(),
  ]);
  if (own.length !== offer.give.length || theirs.length !== offer.get.length) throw badRequest('Uma das camisas não está mais disponível.', 'shirt_gone');
  if ([...own, ...theirs].some((s) => s.deal)) throw badRequest('Uma das camisas já está reservada em outra negociação.', 'shirt_reserved');
  const pick = (from: Seat) => (s: (typeof own)[number]) => ({ shirt: s._id, from, name: s.name, team: s.team, year: s.year ?? null, size: s.size, front: s.front });
  return [...own.map(pick(me)), ...theirs.map(pick(other(me)))];
}
const roundOf = (offer: z.infer<typeof Offer>, by: Seat, items: DealItem[]) => ({
  by, items, cash: offer.cash, cashFrom: offer.cash ? (offer.cashFrom === 'me' ? by : other(by)) : null, note: offer.note, at: new Date(),
});

dealsRouter.get('/', async (req, res) => {
  const { com } = z.object({ com: z.string().regex(/^[0-9a-f]{24}$/i).optional() }).parse(req.query);
  const pair = com && { $or: [{ a: req.userId, b: com }, { a: com, b: req.userId }] };
  const rows = await Deal.find(pair || mine(req)).sort({ updatedAt: -1 }).limit(200).populate('a b', PEOPLE).lean();
  res.json({ deals: rows.map((d) => toCard(d, req.userId)) });
});

dealsRouter.get('/waiting-count', async (req, res) => {
  const rows = await Deal.find({ ...mine(req), status: { $in: ['open', 'accepted'] } }).lean();
  res.json({ count: rows.filter((d) => waitsFor(d, seatOf(d, req.userId))).length });
});

dealsRouter.post('/', limiter({ minutes: 60, limit: 60, by: byUser }), async (req, res) => {
  const { to } = z.object({ to: z.string().regex(/^[0-9a-f]{24}$/i, 'Pessoa inválida.') }).parse(req.body);
  const offer = Offer.parse(req.body);
  if (to === req.userId) throw badRequest('Não dá para negociar com você mesmo.');
  if (!(await User.exists({ _id: to })) || (await isBlocked(req.userId, to))) throw notFound('Usuário não encontrado.');
  if ((await Deal.countDocuments({ a: req.userId, status: 'open' })) >= MAX_OPEN) throw badRequest(`Você já tem ${MAX_OPEN} propostas esperando resposta.`);
  const items = await itemsFor(req, offer, 'a', to);
  const deal = await Deal.create({ a: new Types.ObjectId(req.userId), b: new Types.ObjectId(to), code: newCode(), turn: 'b', rounds: [roundOf(offer, 'a', items)] });
  await tellDeal(deal, 'a', 'offer');
  res.status(201).json(await view(deal, req.userId));
});

dealsRouter.get('/:id', async (req, res) => {
  const deal = await load(req);
  // caiu no meio da entrega: termina agora
  if (deal.status === 'done' && !deal.settled) await settle(deal);
  res.json(await view(deal, req.userId));
});

/** Uma etapa: confere se é a vez dela, muda, grava e avisa o outro lado. */
function step<T extends z.ZodType>(path: string, needs: Step, body: T, act: (deal: DealRow, data: z.infer<T>, me: Seat, req: Request) => DealEvent | null | Promise<DealEvent | null>) {
  dealsRouter.put(`/:id/${path}`, async (req, res) => {
    const data = body.parse(req.body ?? {});
    const deal = await load(req);
    const me = seatOf(deal, req.userId);
    if (!stepsOf(deal, me)[needs]) throw conflict();
    const event = await act(deal, data, me, req);
    await save(deal);
    if (event) await tellDeal(deal, me, event);
    res.json(await view(deal, req.userId));
  });
}
const Nothing = z.object({});

step('counter', 'answer', Offer, async (deal, offer, me, req): Promise<DealEvent> => {
  if (deal.rounds.length >= 40) throw badRequest('São muitas propostas nesta negociação. Comece outra.');
  deal.rounds.push(roundOf(offer, me, await itemsFor(req, offer, me, String(deal[other(me)]), current(deal).items)));
  deal.turn = other(me);
  return 'counter';
});

/** `round` diz qual proposta a pessoa estava vendo: ninguém aceita uma que não leu. */
dealsRouter.put('/:id/accept', async (req, res) => {
  const { round } = z.object({ round: z.number().int() }).parse(req.body);
  const deal = await load(req);
  const me = seatOf(deal, req.userId);
  if (!stepsOf(deal, me).answer || round !== deal.rounds.length) throw conflict();
  // primeiro o aceite, que só um clique consegue gravar; depois a reserva
  deal.status = 'accepted';
  await save(deal);
  if (!(await reserve(deal))) {
    await Deal.updateOne({ _id: deal._id, status: 'accepted' }, { status: 'open' });
    throw badRequest('Uma das camisas não está mais disponível. Faça uma contraproposta.', 'shirt_gone');
  }
  // cancelaram enquanto reservava
  if (!(await Deal.exists({ _id: deal._id, status: 'accepted' }))) {
    await release(deal);
    throw conflict();
  }
  await tellDeal(deal, me, 'accepted');
  res.json(await view(deal, req.userId));
});

step('refuse', 'answer', Nothing, (deal) => {
  deal.status = 'refused';
  return 'refused';
});

dealsRouter.put('/:id/cancel', async (req, res) => {
  const deal = await load(req);
  const me = seatOf(deal, req.userId);
  if (!stepsOf(deal, me).withdraw) throw conflict();
  deal.status = 'cancelled';
  await save(deal);
  await release(deal);
  await forgetPrivate(deal);
  await tellDeal(deal, me, 'cancelled');
  res.json(await view(deal, req.userId));
});

dealsRouter.put('/:id/address', async (req, res) => {
  const { address } = z.object({ address: text(400) }).parse(req.body);
  const deal = await load(req);
  if (deal.status !== 'accepted') throw conflict();
  deal.sides[seatOf(deal, req.userId)].address = address;
  await save(deal);
  res.json(await view(deal, req.userId));
});

const Photos = z.object({ photos: z.array(z.string().max(200)).min(1, 'Envie pelo menos uma foto.').max(6, 'São no máximo 6 fotos.') });
dealsRouter.put('/:id/proof', async (req, res) => {
  const { photos } = Photos.parse(req.body);
  const deal = await load(req);
  const me = seatOf(deal, req.userId);
  if (!stepsOf(deal, me).proof) throw conflict();
  const old = deal.sides[me].proof;
  await assertFreshImages(req.userId, photos);
  Object.assign(deal.sides[me], { proof: photos, proofNote: '' });
  await save(deal);
  await attachImages(photos);
  await discardImages(old);
  await tellDeal(deal, me, 'proof');
  res.json(await view(deal, req.userId));
});

step('review', 'review', z.object({ ok: z.boolean(), note: text(300).default('') }), async (deal, { ok, note }, me): Promise<DealEvent> => {
  const side = deal.sides[other(me)];
  side.proofOk = ok;
  side.proofNote = ok ? '' : note;
  if (ok) return 'proofOk';
  const old = [...side.proof];
  side.proof = [];
  await save(deal);
  await discardImages(old);
  return 'proofRetry';
});
step('paid', 'pay', Nothing, (deal, _, me) => {
  deal.sides[me].paidAt = new Date();
  return 'paid';
});
step('paid-ok', 'confirmPay', Nothing, (deal, _, me) => {
  deal.sides[other(me)].paidOk = true;
  return 'paidOk';
});
step('sent', 'send', z.object({ tracking: text(80).default('') }), (deal, { tracking }, me) => {
  Object.assign(deal.sides[me], { sentAt: new Date(), tracking });
  return 'sent';
});
step('problem', 'problem', z.object({ text: text(1000).min(1, 'Conte o que aconteceu.') }), (deal, data, me) => {
  deal.problem = { by: me, text: data.text };
  deal.status = 'problem';
  return 'problem';
});
step('solved', 'solve', Nothing, (deal) => {
  deal.problem = null;
  deal.status = 'accepted';
  return 'solved';
});
step('rate', 'rate', z.object({ good: z.boolean(), text: text(300).default('') }), (deal, data, me) => {
  deal.sides[me].rating = data;
  return null;
});

dealsRouter.put('/:id/received', async (req, res) => {
  const deal = await load(req);
  const me = seatOf(deal, req.userId);
  if (!stepsOf(deal, me).receive) throw conflict();
  deal.sides[me].receivedAt = new Date();
  const done = isComplete(deal);
  if (done) deal.status = 'done';
  await save(deal);
  if (done) {
    await settle(deal);
    await tellDeal(deal, me, 'done');
  }
  res.json(await view(deal, req.userId));
});
