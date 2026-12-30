import { Router, type Request } from 'express';
import { History, toArchive, toHistory } from '../models/History.js';
import { SUMMARY_PROJECTION, Shirt, toSummary, visibleTo } from '../models/Shirt.js';
import { Match, playedBy, toMatch } from '../models/Match.js';
import { openToRead } from '../middleware/auth.js';
import { notFound } from '../lib/errors.js';
import { thumbUrl } from '../lib/storage.js';
import { slug } from '../lib/text.js';

export const teamsRouter = Router();
teamsRouter.use(openToRead);

const MAX_SHIRTS = 300;
const { sponsors: _hidden, ...PROJECTION } = SUMMARY_PROJECTION;

/** A grafia mais usada vira o nome do time; no empate, a que tem maiúscula. */
const commonest = (names: string[]) => {
  const count = new Map<string, number>();
  for (const n of names) count.set(n, (count.get(n) ?? 0) + 1);
  return [...count].sort((a, b) => b[1] - a[1] || Number(b[0] !== b[0].toLowerCase()) - Number(a[0] !== a[0].toLowerCase()))[0]?.[0] ?? '';
};

/** Os times que têm camisa que eu posso ver ou alguma história aprovada. */
teamsRouter.get('/', async (req: Request, res) => {
  const [shirts, history] = await Promise.all([
    Shirt.find({ $and: [{ team: { $ne: '' } }, await visibleTo(req)] }, 'team owner').lean(),
    History.find({ status: 'approved' }, 'team slug kind topic name photo year').sort({ year: 1, _id: 1 }).lean(),
  ]);
  const teams = new Map<string, { names: string[]; shirts: number; owners: Set<string>; trophies: number; crest: string | null; city: string }>();
  const entry = (key: string) => {
    if (!teams.has(key)) teams.set(key, { names: [], shirts: 0, owners: new Set(), trophies: 0, crest: null, city: '' });
    return teams.get(key)!;
  };
  for (const s of shirts) {
    const key = slug(s.team);
    if (!key) continue;
    const team = entry(key);
    team.names.push(s.team);
    team.shirts++;
    team.owners.add(String(s.owner));
  }
  for (const h of history) {
    const team = entry(h.slug);
    team.names.push(h.team);
    if (h.kind === 'trophy') team.trophies++;
    if (h.kind === 'crest') team.crest = thumbUrl(h.photo);
    if (h.topic === 'city') team.city = h.name;
  }
  res.json({
    teams: [...teams]
      .map(([key, t]) => ({ slug: key, name: commonest(t.names), shirts: t.shirts, collectors: t.owners.size, trophies: t.trophies, crest: t.crest, city: t.city }))
      .sort((a, b) => b.shirts - a.shirts || a.name.localeCompare(b.name, 'pt-BR')),
  });
});

teamsRouter.get('/:slug', async (req, res) => {
  const key = slug(req.params.slug);
  const seen = await visibleTo(req);
  const [spellings, history, archive, matches] = await Promise.all([
    Shirt.distinct('team', { $and: [{ team: { $ne: '' } }, seen] }),
    History.find({ slug: key, status: 'approved', kind: { $ne: 'archive' } }).sort({ year: 1, _id: 1 }).populate('author', 'name avatar').lean(),
    History.find({ slug: key, status: 'approved', kind: 'archive' }).sort({ date: 1, _id: 1 }).populate('author', 'name avatar').populate('match').lean(),
    Match.find(playedBy(key)).sort({ date: 1 }).limit(MAX_SHIRTS).lean(),
  ]);
  const shirts = await Shirt.find({ $and: [{ team: { $in: spellings.filter((n) => slug(n) === key) } }, seen] }, PROJECTION).lean();
  if (!shirts.length && !history.length && !archive.length && !matches.length) throw notFound('Time não encontrado.');
  history.sort((a, b) => Number(!a.year) - Number(!b.year)); // sem ano, no fim
  shirts.sort((a, b) => (a.year ?? 9999) - (b.year ?? 9999) || String(a._id).localeCompare(String(b._id)));

  /** Fabricantes e patrocinadores, com os anos em que aparecem nas camisas. */
  const marks = (read: (s: (typeof shirts)[number]) => string) => {
    const list = new Map<string, { slug: string; name: string; years: number[] }>();
    for (const s of shirts)
      for (const name of read(s).split(',').map((n) => n.trim())) {
        const id = slug(name);
        if (!id) continue;
        if (!list.has(id)) list.set(id, { slug: id, name, years: [] });
        const { years } = list.get(id)!;
        if (s.year && !years.includes(s.year)) years.push(s.year);
      }
    return [...list.values()];
  };
  const of = (kind: string) => history.filter((h) => h.kind === kind).map(toHistory);
  res.json({
    slug: key,
    name: commonest([...shirts.map((s) => s.team), ...[...history, ...archive].map((h) => h.team), ...matches.map((m) => (slug(m.home) === key ? m.home : m.away))]),
    trophies: of('trophy'),
    idols: of('idol'),
    crests: of('crest'),
    moments: of('moment'),
    stadiums: of('stadium'),
    coaches: of('coach'),
    facts: of('fact'),
    chapters: of('chapter'),
    archive: archive.map(toArchive),
    matches: matches.map((m) => ({ ...toMatch(m, req.userId), phase: m.sheet!.phase, text: m.sheet!.text })),
    makers: marks((s) => s.maker || ''),
    sponsors: marks((s) => s.sponsors || ''),
    collectors: new Set(shirts.map((s) => String(s.owner))).size,
    shirtCount: shirts.length,
    shirts: shirts.slice(0, MAX_SHIRTS).map((s) => toSummary(s, req.viewerId)),
  });
});
