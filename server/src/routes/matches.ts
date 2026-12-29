import { Router } from 'express';
import { z } from 'zod';
import { Match, matchKey, matchSearch, toMatch } from '../models/Match.js';
import { SUMMARY_PROJECTION, Shirt, toSummary, visibleTo } from '../models/Shirt.js';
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

matchesRouter.get('/:id', async (req, res) => {
  const match = await Match.findById(req.params.id).lean();
  if (!match) throw notFound('Jogo não encontrado.');
  const shirts = await Shirt.find({ $and: [{ 'matches.match': match._id }, await visibleTo(req.userId)] }, SUMMARY_PROJECTION)
    .sort({ _id: -1 })
    .limit(200)
    .lean();
  res.json({ match: toMatch(match, req.userId), shirts: shirts.map((s) => toSummary(s, req.userId)) });
});

/** Só quem cadastrou corrige: outras pessoas também dependem do jogo. */
matchesRouter.put('/:id', async (req, res) => {
  const body = MatchBody.parse(req.body);
  const match = await Match.findOne({ _id: req.params.id, createdBy: req.userId });
  if (!match) throw notFound('Jogo não encontrado.');
  match.set({ ...body, key: matchKey(body), search: matchSearch(body) });
  await match.save().catch((err) => {
    throw err?.code === 11000 ? new HttpError(409, 'match_exists', 'Esse jogo já está cadastrado.') : err;
  });
  res.json({ match: toMatch(match, req.userId) });
});
