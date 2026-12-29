import { Router, type Request } from 'express';
import { z } from 'zod';
import { FACT_TOPIC, HISTORY_KIND, History, TROPHY_LEVEL, toHistory, type HistoryDoc } from '../models/History.js';
import { assertFreshImages, attachImages, discardImages } from '../models/Image.js';
import { User } from '../models/User.js';
import { requireAuth } from '../middleware/auth.js';
import { HttpError, badRequest, notFound } from '../lib/errors.js';
import { slug, text } from '../lib/text.js';

export const historyRouter = Router();
historyRouter.use(requireAuth);

const MAX_PENDING = 30;
const isAdmin = async (req: Request) => !!(await User.exists({ _id: req.userId, admin: true }));
async function requireAdmin(req: Request) {
  if (!(await isAdmin(req))) throw new HttpError(403, 'forbidden', 'Só quem administra o site pode fazer isso.');
}

/** Destes pode haver vários; dos outros dados da ficha, um só. */
const MANY = ['nickname', 'rival'];
const STAYS = ['idol', 'coach', 'stadium'];

const year = z.number().int().min(1860, 'Ano inválido.').max(2100, 'Ano inválido.').nullable().default(null);
const Body = z
  .object({
    kind: z.enum(HISTORY_KIND),
    team: text(80).refine((v) => slug(v), 'Informe o time.'),
    topic: z.enum(FACT_TOPIC).nullable().default(null),
    name: text(80).default(''),
    year,
    until: year,
    decade: z.boolean().default(false),
    level: z.enum(TROPHY_LEVEL).nullable().default(null),
    number: text(4).default(''),
    text: text(1000).default(''),
    source: text(200).refine((v) => v.length > 2, 'Diga de onde veio essa informação.'),
    photo: z.string().max(200).nullable().default(null),
    replaces: z.string().regex(/^[0-9a-f]{24}$/).nullable().default(null),
  })
  .superRefine((v, ctx) => {
    const wrong = (message: string) => ctx.addIssue({ code: 'custom', message });
    if (v.kind !== 'crest' && !slug(v.name)) wrong('Informe o nome.');
    if (v.kind === 'fact' && !v.topic) wrong('Escolha qual dado é.');
    if ((['trophy', 'crest', 'moment'].includes(v.kind) || v.topic === 'founded') && !v.year) wrong('Informe o ano.');
    if (v.kind === 'trophy' && !v.level) wrong('Informe o tipo de competição.');
    if (v.kind === 'crest' && !v.photo) wrong('Coloque a imagem do escudo.');
    if (v.until && (!v.year || v.until < v.year)) wrong('Confira os anos.');
  })
  // o que não é daquele tipo não fica guardado
  .transform((v) => ({
    ...v,
    name: v.kind === 'crest' ? '' : v.name,
    topic: v.kind === 'fact' ? v.topic : null,
    year: v.kind === 'fact' && v.topic !== 'founded' ? null : v.year,
    until: STAYS.includes(v.kind) ? v.until : null,
    number: v.kind === 'idol' ? v.number : '',
    decade: v.kind === 'crest' && v.decade,
    level: v.kind === 'trophy' ? v.level : null,
  }));

/** Leva uma proposta para a página. A correção muda a original e some. */
async function approve(id: unknown) {
  const doc = await History.findOneAndUpdate({ _id: id as string, status: 'pending' }, { status: 'approved', reason: '' }, { returnDocument: 'after' });
  if (!doc) throw notFound('Essa proposta já foi respondida.');
  if (!doc.replaces) return doc;
  const { team, slug: key, topic, name, year, until, decade, level, number, text, source, photo } = doc;
  const old = await History.findOneAndUpdate({ _id: doc.replaces, status: 'approved' }, { team, slug: key, topic, name, year, until, decade, level, number, text, source, photo });
  // a original foi apagada nesse meio tempo: a correção entra no lugar dela
  if (!old) return doc.set({ replaces: null }).save();
  await doc.deleteOne();
  if (old.photo && old.photo !== photo) {
    // outras correções da mesma peça ainda podiam apontar para a foto antiga
    await History.updateMany({ replaces: old._id, photo: old.photo }, { photo });
    await discardImages([old.photo]);
  }
  return (await History.findById(old._id))!;
}

/** A foto que só esta proposta usa. */
async function dropPhoto(doc: { _id: HistoryDoc['_id']; photo: string | null }) {
  if (doc.photo && !(await History.exists({ _id: { $ne: doc._id }, photo: doc.photo }))) await discardImages([doc.photo]);
}

historyRouter.post('/', async (req, res) => {
  const data = Body.parse(req.body);
  const admin = await isAdmin(req);
  const old = data.replaces ? await History.findOne({ _id: data.replaces, status: 'approved', kind: data.kind }).lean() : null;
  if (data.replaces && !old) throw notFound('Isso não está mais na página do time.');
  if (!admin && (await History.countDocuments({ author: req.userId, status: 'pending' })) >= MAX_PENDING) throw badRequest(`Você já tem ${MAX_PENDING} propostas esperando resposta.`);
  const key = slug(data.team);
  if (data.kind !== 'crest') {
    const when = ['trophy', 'moment'].includes(data.kind) && { year: data.year };
    const same = await History.find({ slug: key, kind: data.kind, status: 'approved', topic: data.topic, ...when, _id: { $ne: old?._id } }, 'name').lean();
    const single = data.topic && !MANY.includes(data.topic);
    if (same.some((s) => single || slug(s.name) === slug(data.name))) throw badRequest('Isso já está na página do time. Abra e use "Corrigir".', 'duplicate');
  }
  const added = data.photo && data.photo !== old?.photo ? [data.photo] : [];
  await assertFreshImages(req.userId, added);
  const doc = await History.create({ ...data, slug: key, author: req.userId });
  await attachImages(added);
  const done = admin ? await approve(doc._id) : doc;
  res.status(201).json({ item: toHistory(done) });
});

/** Os escudos de alguns times, para a linha do tempo. */
historyRouter.get('/crests', async (req, res) => {
  const { times } = z.object({ times: z.string().max(4000).default('') }).parse(req.query);
  const crests = await History.find({ kind: 'crest', status: 'approved', slug: { $in: times.split(',').filter(Boolean).slice(0, 200) } }).sort({ year: 1, _id: 1 }).lean();
  res.json({ crests: crests.map(toHistory) });
});

/** O que eu propus e ainda não entrou e, para quem administra, o que espera resposta. */
historyRouter.get('/proposals', async (req, res) => {
  const [mine, waiting] = await Promise.all([
    History.find({ author: req.userId, status: { $ne: 'approved' } }).sort({ _id: -1 }).limit(100).lean(),
    (await isAdmin(req)) ? History.find({ status: 'pending' }).sort({ _id: 1 }).limit(100).populate('author', 'name avatar').lean() : [],
  ]);
  const originals = await History.find({ _id: { $in: waiting.map((h) => h.replaces).filter((id) => id) } }).lean();
  res.json({ mine: mine.map(toHistory), waiting: waiting.map((h) => ({ ...toHistory(h), before: originals.filter((o) => String(o._id) === String(h.replaces)).map(toHistory)[0] ?? null })) });
});

historyRouter.put('/:id/approve', async (req, res) => {
  await requireAdmin(req);
  res.json({ item: toHistory(await approve(req.params.id)) });
});

historyRouter.put('/:id/refuse', async (req, res) => {
  await requireAdmin(req);
  const { reason } = z.object({ reason: text(300).default('') }).parse(req.body);
  const doc = await History.findOneAndUpdate({ _id: req.params.id, status: 'pending' }, { status: 'refused', reason, photo: null });
  if (!doc) throw notFound('Essa proposta já foi respondida.');
  await dropPhoto(doc);
  res.status(204).end();
});

/** Quem administra tira qualquer coisa; o autor desiste do que ainda não entrou. */
historyRouter.delete('/:id', async (req, res) => {
  const doc = await History.findOneAndDelete({ _id: req.params.id, ...(!(await isAdmin(req)) && { author: req.userId, status: { $ne: 'approved' } }) });
  if (!doc) throw notFound('Não encontrado.');
  await dropPhoto(doc);
  res.status(204).end();
});
