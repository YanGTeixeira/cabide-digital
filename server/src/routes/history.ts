import { Router, type Request } from 'express';
import { z } from 'zod';
import { FACT_TOPIC, HISTORY_KIND, History, MEDIUM, TROPHY_LEVEL, toHistory, toProposal, type HistoryDoc } from '../models/History.js';
import { assertFreshImages, attachImages, discardImages } from '../models/Image.js';
import { User } from '../models/User.js';
import { openToRead, requireAuth } from '../middleware/auth.js';
import { Match } from '../models/Match.js';
import { HttpError, badRequest, notFound } from '../lib/errors.js';
import { mentionsIn } from '../lib/mentions.js';
import { optionalDate, slug, text } from '../lib/text.js';

export const historyRouter = Router();
historyRouter.use(openToRead);

const MAX_PENDING = 30;
export const isAdmin = async (req: Request) => !!(await User.exists({ _id: req.userId, admin: true }));
export async function requireAdmin(req: Request) {
  if (!(await isAdmin(req))) throw new HttpError(403, 'forbidden', 'Só quem administra o site pode fazer isso.');
}

/** Destes pode haver vários; dos outros dados da ficha, um só. */
const MANY = ['nickname', 'rival'];
const STAYS = ['idol', 'coach', 'stadium', 'chapter'];

const year = z.number().int().min(1860, 'Ano inválido.').max(2100, 'Ano inválido.').nullable().default(null);
const MAX_WORKS = 30;
const WorkBody = z.object({
  year: z.number().int().min(1860, 'Ano inválido.').max(2100, 'Ano inválido.'),
  title: text(80).refine((v) => v.length > 0, 'Dê um título a cada mudança do estádio.'),
  text: text(1000).default(''),
  source: text(300).default(''),
});
const Body = z
  .object({
    // a súmula entra por /matches/:id/sheet
    kind: z.enum(HISTORY_KIND).exclude(['match']),
    team: text(80).refine((v) => slug(v), 'Informe o time.'),
    topic: z.enum(FACT_TOPIC).nullable().default(null),
    name: text(80).default(''),
    medium: z.enum(MEDIUM).nullable().default(null),
    date: optionalDate.default(''),
    outlet: text(80).default(''),
    deck: text(200).default(''),
    aside: text(1500).default(''),
    year,
    until: year,
    decade: z.boolean().default(false),
    level: z.enum(TROPHY_LEVEL).nullable().default(null),
    number: text(4).default(''),
    text: text(4000).default(''),
    source: text(300).refine((v) => v.length > 2, 'Diga de onde veio essa informação.'),
    works: z.array(WorkBody).max(MAX_WORKS).default([]),
    photo: z.string().max(200).nullable().default(null),
    match: z.string().regex(/^[0-9a-f]{24}$/).nullable().default(null),
    replaces: z.string().regex(/^[0-9a-f]{24}$/).nullable().default(null),
  })
  .superRefine((v, ctx) => {
    const wrong = (message: string) => ctx.addIssue({ code: 'custom', message });
    if (v.kind !== 'crest' && !slug(v.name)) wrong('Informe o nome.');
    if (v.kind === 'fact' && !v.topic) wrong('Escolha qual dado é.');
    if (v.topic === 'summary' && !v.text) wrong('Escreva o resumo.');
    if ((['trophy', 'crest', 'moment', 'chapter'].includes(v.kind) || v.topic === 'founded') && !v.year) wrong('Informe o ano.');
    if (v.kind === 'trophy' && !v.level) wrong('Informe o tipo de competição.');
    if (v.kind === 'crest' && !v.photo) wrong('Coloque a imagem do escudo.');
    if (v.kind === 'archive') {
      if (!v.medium) wrong('Diga se é jornal, foto ou documento.');
      if (!v.date) wrong('Informe a data.');
      if (v.medium === 'edition' && !v.match) wrong('Escolha o jogo da capa.');
      if (v.medium === 'edition' ? !v.text : !v.photo && !v.text) wrong('Coloque a imagem ou conte o que ela diz.');
    } else if (v.kind === 'chapter') {
      if (!v.text) wrong('Escreva o capítulo.');
    } else if (v.text.length > 1000) wrong('O texto pode ter até 1000 letras.');
    if (v.until && (!v.year || v.until < v.year)) wrong('Confira os anos.');
  })
  // o que não é daquele tipo não fica guardado
  .transform((v) => ({
    ...v,
    name: v.kind === 'crest' ? '' : v.name,
    topic: v.kind === 'fact' ? v.topic : null,
    medium: v.kind === 'archive' ? v.medium : null,
    date: v.kind === 'archive' ? v.date : '',
    outlet: v.kind === 'archive' ? v.outlet : '',
    deck: v.medium === 'edition' && v.kind === 'archive' ? v.deck : '',
    aside: v.medium === 'edition' && v.kind === 'archive' ? v.aside : '',
    year: v.kind === 'archive' ? Number(v.date.slice(0, 4)) : v.kind === 'fact' && v.topic !== 'founded' ? null : v.year,
    until: STAYS.includes(v.kind) ? v.until : null,
    number: v.kind === 'idol' ? v.number : '',
    decade: v.kind === 'crest' && v.decade,
    level: v.kind === 'trophy' ? v.level : null,
    works: v.kind === 'stadium' ? [...v.works].sort((a, b) => a.year - b.year) : [],
    match: ['trophy', 'moment', 'archive'].includes(v.kind) ? v.match : null,
  }));

/** Leva uma proposta para a página. A correção muda a original e some. */
async function approve(id: unknown) {
  const doc = await History.findOneAndUpdate({ _id: id as string, status: 'pending' }, { status: 'approved', reason: '' }, { returnDocument: 'after' });
  if (!doc) throw notFound('Essa proposta já foi respondida.');
  if (doc.kind === 'match') return publishSheet(doc);
  if (!doc.replaces) return doc;
  const { team, slug: key, topic, name, medium, date, outlet, deck, aside, year, until, decade, level, number, text, source, photo, match, works, mentions } = doc;
  const old = await History.findOneAndUpdate({ _id: doc.replaces, status: 'approved' }, { team, slug: key, topic, name, medium, date, outlet, deck, aside, year, until, decade, level, number, text, source, photo, match, works, mentions });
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

/** A súmula aprovada passa a ser parte do jogo, e a proposta some. */
async function publishSheet(doc: HistoryDoc) {
  const { text, source, photo, author } = doc;
  const old = await Match.findOneAndUpdate({ _id: doc.match }, { sheet: { ...doc.sheet!, text, source, photo, author } }).lean();
  if (!old) throw notFound('Jogo não encontrado.');
  await History.deleteOne({ _id: doc._id });
  const before = old.sheet?.photo;
  if (before && before !== photo) {
    await History.updateMany({ match: old._id, photo: before }, { photo });
    await discardImages([before]);
  }
  return doc;
}

/** A foto que só esta proposta usa. */
async function dropPhoto(doc: { _id: HistoryDoc['_id']; photo: string | null }) {
  if (doc.photo && !(await History.exists({ _id: { $ne: doc._id }, photo: doc.photo })) && !(await Match.exists({ 'sheet.photo': doc.photo }))) await discardImages([doc.photo]);
}

/** Guarda uma proposta com a foto dela. De quem administra, já sai publicada. */
export async function propose(req: Request, data: Partial<HistoryDoc>, keptPhoto?: string | null) {
  const admin = await isAdmin(req);
  if (!admin && (await History.countDocuments({ author: req.userId, status: 'pending' })) >= MAX_PENDING) throw badRequest(`Você já tem ${MAX_PENDING} propostas esperando resposta.`);
  const added = data.photo && data.photo !== keptPhoto ? [data.photo] : [];
  await assertFreshImages(req.userId, added);
  const doc = await History.create({ ...data, author: req.userId });
  await attachImages(added);
  return admin ? approve(doc._id) : doc;
}

historyRouter.post('/', async (req, res) => {
  const data = Body.parse(req.body);
  const old = data.replaces ? await History.findOne({ _id: data.replaces, status: 'approved', kind: data.kind }).lean() : null;
  if (data.replaces && !old) throw notFound('Isso não está mais na página do time.');
  if (data.match && !(await Match.exists({ _id: data.match }))) throw notFound('Jogo não encontrado.');
  const key = slug(data.team);
  if (data.kind !== 'crest') {
    const when = data.kind === 'archive' ? { date: data.date, outlet: data.outlet } : ['trophy', 'moment'].includes(data.kind) && { year: data.year };
    const same = await History.find({ slug: key, kind: data.kind, status: 'approved', topic: data.topic, ...when, _id: { $ne: old?._id } }, 'name').lean();
    const single = data.topic && !MANY.includes(data.topic);
    if (same.some((s) => single || slug(s.name) === slug(data.name))) throw badRequest('Isso já está na página do time. Abra e use "Corrigir".', 'duplicate');
  }
  const known = await History.distinct('mentions', { slug: key, status: 'approved' });
  const said = [data.name, data.deck, data.text, ...data.works.flatMap((w) => [w.title, w.text])].join('\n');
  // o que esta peça já ligava vale mais que o resto da página
  const kept = mentionsIn(said, old?.mentions ?? []);
  const mentions = [...kept, ...mentionsIn(said, known).filter((m) => !kept.some((k) => k.text === m.text))];
  const done = await propose(req, { ...data, slug: key, mentions } as unknown as Partial<HistoryDoc>, old?.photo);
  res.status(201).json({ item: toHistory(done) });
});

/** Os escudos de alguns times, para a linha do tempo. */
historyRouter.get('/crests', async (req, res) => {
  const { times } = z.object({ times: z.string().max(4000).default('') }).parse(req.query);
  const crests = await History.find({ kind: 'crest', status: 'approved', slug: { $in: times.split(',').filter(Boolean).slice(0, 200) } }).sort({ year: 1, _id: 1 }).lean();
  res.json({ crests: crests.map(toHistory) });
});

/** O que eu propus e ainda não entrou e, para quem administra, o que espera resposta. */
historyRouter.get('/proposals', requireAuth, async (req, res) => {
  const [mine, waiting] = await Promise.all([
    History.find({ author: req.userId, status: { $ne: 'approved' } }).sort({ _id: -1 }).limit(100).populate('match').lean(),
    (await isAdmin(req)) ? History.find({ status: 'pending' }).sort({ _id: 1 }).limit(100).populate('author', 'name avatar').populate('match').lean() : [],
  ]);
  const originals = await History.find({ _id: { $in: waiting.map((h) => h.replaces).filter((id) => id) } }).lean();
  res.json({ mine: mine.map(toProposal), waiting: waiting.map((h) => ({ ...toProposal(h), before: originals.filter((o) => String(o._id) === String(h.replaces)).map(toHistory)[0] ?? null })) });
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
