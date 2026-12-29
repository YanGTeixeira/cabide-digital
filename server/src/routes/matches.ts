import { Router } from 'express';
import { z } from 'zod';
import { CARD, GOAL_KIND, Match, PERIOD, SIDE, flipSheet, matchKey, matchSearch, toMatch, toSheet, type MatchDoc } from '../models/Match.js';
import { History, toHistory, type HistoryDoc } from '../models/History.js';
import { discardImages } from '../models/Image.js';
import { User, toPerson } from '../models/User.js';
import { propose, requireAdmin } from './history.js';
import { SUMMARY_PROJECTION, Shirt, toSummary, visibleTo } from '../models/Shirt.js';
import { thumbUrl } from '../lib/storage.js';
import { requireAuth } from '../middleware/auth.js';
import { HttpError, notFound } from '../lib/errors.js';
import { partialDate, slug, text } from '../lib/text.js';

export const matchesRouter = Router();
matchesRouter.use(requireAuth);

const team = text(80).refine((v) => slug(v), 'Informe os dois times.');
const score = z.number().int().min(0, 'Placar inválido.').max(99, 'Placar inválido.').nullable().default(null);
const MatchBody = z
  .object({
    home: team,
    away: team,
    homeScore: score,
    awayScore: score,
    date: partialDate,
    competition: text(80).default(''),
    stadium: text(80).default(''),
  })
  .refine((m) => slug(m.home) !== slug(m.away), 'Os dois times são iguais.')
  .refine((m) => (m.homeScore === null) === (m.awayScore === null), 'Informe o placar dos dois times.');

/** Busca por times, ano ou campeonato; toda palavra precisa aparecer. */
matchesRouter.get('/', async (req, res) => {
  const { q } = z.object({ q: z.string().max(120).default('') }).parse(req.query);
  const words = slug(q).split('-').filter((w) => w && w !== 'x');
  if (words.join('').length < 2) {
    res.json({ matches: [] });
    return;
  }
  // `search` já está sem acento, e slug só deixa letras e números, então é seguro no regex
  const rows = await Match.find({ $and: words.map((w) => ({ search: { $regex: w } })) }).sort({ date: -1 }).limit(20).lean();
  res.json({ matches: rows.map((m) => toMatch(m, req.userId)) });
});

/** Cadastra ou devolve o mesmo jogo, se alguém já cadastrou. */
matchesRouter.post('/', async (req, res) => {
  const body = MatchBody.parse(req.body);
  const key = matchKey(body);
  const existing = await Match.findOne({ key }).lean();
  if (existing) {
    res.json({ match: toMatch(existing, req.userId) });
    return;
  }
  const match = await Match.findOneAndUpdate(
    { key },
    { $setOnInsert: { ...body, search: matchSearch(body), createdBy: req.userId } },
    { upsert: true, returnDocument: 'after' }
  ).lean();
  res.status(201).json({ match: toMatch(match!, req.userId) });
});

/** O escudo que o time usava, e quem da escalação tem página: por camisa daquele time ou por ser ídolo dele naqueles anos. */
async function aboutSide(match: MatchDoc, side: 'home' | 'away', shown: object) {
  const key = slug(match[side]);
  const year = Number(match.date.slice(0, 4));
  const history = await History.find({ slug: key, status: 'approved' }).sort({ year: 1, _id: 1 }).lean();
  const crest = history.filter((h) => h.kind === 'crest' && h.year! <= year).pop();
  const { sheet } = match;
  const names = sheet ? [...sheet[side].players, ...sheet.goals, ...sheet.cards].map((p) => p.name).concat(sheet.subs.flatMap((s) => [s.in, s.out])) : [];
  const wanted = [...new Set(names.map(slug))].filter(Boolean);
  const shirts = wanted.length ? await Shirt.find({ $and: [{ people: { $in: wanted } }, shown] }, 'team people').lean() : [];
  const known = new Set(shirts.filter((s) => slug(s.team) === key).flatMap((s) => (s.people ?? []) as string[]));
  for (const h of history) if (h.kind === 'idol' && (!h.year || (h.year <= year && year <= (h.until ?? h.year)))) known.add(slug(h.name));
  return { slug: key, crest: crest ? thumbUrl(crest.photo) : null, hasPage: !!sheet || history.length > 0, players: wanted.filter((n) => known.has(n)) };
}

matchesRouter.get('/:id', async (req, res) => {
  const match = await Match.findById(req.params.id).lean();
  if (!match) throw notFound('Jogo não encontrado.');
  const shown = await visibleTo(req);
  const shirts = await Shirt.find({ $and: [{ 'matches.match': match._id }, shown] }, SUMMARY_PROJECTION)
    .sort({ _id: -1 })
    .limit(200)
    .lean();
  const [home, away, author, archive] = await Promise.all([
    aboutSide(match, 'home', shown),
    aboutSide(match, 'away', shown),
    match.sheet?.author ? User.findById(match.sheet.author, 'name avatar').lean() : null,
    History.find({ match: match._id, kind: 'archive', status: 'approved' }).sort({ date: 1, _id: 1 }).populate('author', 'name avatar').lean(),
  ]);
  res.json({
    match: toMatch(match, req.userId),
    sheet: match.sheet ? toSheet(match.sheet) : null,
    author: author ? toPerson(author) : null,
    home,
    away,
    archive: archive.map(toHistory),
    shirts: shirts.map((s) => toSummary(s, req.viewerId)),
  });
});

/** Só quem cadastrou corrige: outras pessoas também dependem do jogo. */
matchesRouter.put('/:id', async (req, res) => {
  const body = MatchBody.parse(req.body);
  const match = await Match.findOne({ _id: req.params.id, createdBy: req.userId });
  if (!match) throw notFound('Jogo não encontrado.');
  // só trocou o mando: a súmula, e a que espera resposta, trocam de lado junto
  if (slug(body.home) === slug(match.away) && slug(body.away) === slug(match.home)) {
    if (match.sheet) match.set({ sheet: flipSheet(match.sheet) });
    for (const h of await History.find({ kind: 'match', match: match._id, sheet: { $ne: null } })) await h.set({ sheet: flipSheet(h.sheet!) }).save();
  }
  match.set({ ...body, key: matchKey(body), search: matchSearch(body) });
  await match.save().catch((err) => {
    throw err?.code === 11000 ? new HttpError(409, 'match_exists', 'Esse jogo já está cadastrado.') : err;
  });
  res.json({ match: toMatch(match, req.userId) });
});

const count = (max: number) => z.number().int().min(0, 'Número inválido.').max(max, 'Número inválido.').nullable().default(null);
const person = text(60).refine((v) => slug(v), 'Informe o nome.');
const at = { side: z.enum(SIDE), minute: count(150), added: count(60), period: z.enum(PERIOD).nullable().default(null) };
const Lineup = z
  .object({
    coach: text(60).default(''),
    players: z.array(z.object({ number: text(4).default(''), name: person, bench: z.boolean().default(false), captain: z.boolean().default(false) })).max(40).default([]),
  })
  .default({ coach: '', players: [] });
const SheetBody = z
  .object({
    phase: text(80).default(''),
    time: z.union([z.literal(''), z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Horário inválido.')]).default(''),
    crowd: count(300_000),
    paid: count(300_000),
    gate: text(60).default(''),
    referee: text(80).default(''),
    assistants: z.array(person).max(6).default([]),
    extraHome: count(99),
    extraAway: count(99),
    penHome: count(99),
    penAway: count(99),
    home: Lineup,
    away: Lineup,
    goals: z.array(z.object({ ...at, name: person, kind: z.enum(GOAL_KIND).default('goal') })).max(60).default([]),
    cards: z.array(z.object({ ...at, name: person, color: z.enum(CARD) })).max(60).default([]),
    subs: z.array(z.object({ ...at, out: text(60).default(''), in: person })).max(40).default([]),
    text: text(3000).default(''),
    source: text(300).refine((v) => v.length > 2, 'Diga de onde veio essa informação.'),
    photo: z.string().max(200).nullable().default(null),
  })
  .refine((s) => (s.extraHome === null) === (s.extraAway === null) && (s.penHome === null) === (s.penAway === null), 'Informe o placar dos dois times.');

/** A súmula é história do clube: qualquer pessoa propõe, com fonte, e quem administra aprova. */
matchesRouter.post('/:id/sheet', async (req, res) => {
  const { text: story, source, photo, ...sheet } = SheetBody.parse(req.body);
  const match = await Match.findById(req.params.id).lean();
  if (!match) throw notFound('Jogo não encontrado.');
  const data: Partial<HistoryDoc> = { kind: 'match', team: match.home, slug: slug(match.home), year: Number(match.date.slice(0, 4)), match: match._id, sheet, text: story, source, photo };
  await propose(req, data, match.sheet?.photo);
  res.status(201).json({ ok: true });
});

/** Tira a súmula; o jogo e as camisas ligadas a ele ficam. */
matchesRouter.delete('/:id/sheet', async (req, res) => {
  await requireAdmin(req);
  const old = await Match.findOneAndUpdate({ _id: req.params.id, sheet: { $ne: null } }, { sheet: null }).lean();
  if (!old) throw notFound('Não encontrado.');
  const photo = old.sheet?.photo;
  if (photo && !(await History.exists({ photo }))) await discardImages([photo]);
  res.status(204).end();
});
