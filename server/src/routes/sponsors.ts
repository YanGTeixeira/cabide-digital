import { Router, type Request } from 'express';
import { assertFreshImages, attachImages, discardImages } from '../models/Image.js';
import { roomPhotos } from '../models/Room.js';
import { SUMMARY_PROJECTION, Shirt, toSummary, visibleTo } from '../models/Shirt.js';
import { Sponsor } from '../models/Sponsor.js';
import { User, toPerson } from '../models/User.js';
import { requireAuth } from '../middleware/auth.js';
import { badRequest, notFound } from '../lib/errors.js';
import { slug, text } from '../lib/text.js';
import { StoryBody, toMedia } from './rooms.js';

const { sponsors: _hidden, ...PROJECTION } = SUMMARY_PROJECTION;

/** Camisas com patrocínio que quem olha pode ver, das mais antigas pras mais novas. */
async function sponsored(owner: string, req: Request) {
  const shirts = await Shirt.find({ $and: [{ owner, sponsors: { $nin: ['', null] } }, await visibleTo(req)] }, PROJECTION).lean();
  return shirts
    .sort((a, b) => (a.year ?? 9999) - (b.year ?? 9999) || a._id.toString().localeCompare(b._id.toString()))
    .map((shirt) => ({ shirt, names: shirt.sponsors.split(',').map((n) => n.trim()).filter((n) => slug(n)) }));
}

/** Todos os patrocinadores do museu: os das camisas e, para o dono, os cadastrados que ainda não têm camisa. */
export async function sponsorsOf(owner: string, req: Request) {
  const list = new Map<string, { slug: string; name: string; text: string; told: boolean; years: number[]; count: number; thumbs: (string | null)[] }>();
  const entry = (name: string) => {
    const key = slug(name);
    if (!list.has(key)) list.set(key, { slug: key, name, text: '', told: false, years: [], count: 0, thumbs: [] });
    return list.get(key)!;
  };
  for (const { shirt, names } of await sponsored(owner, req))
    // o mesmo nome escrito duas vezes na ficha conta uma camisa só
    for (const name of new Map(names.map((n) => [slug(n), n])).values()) {
      const s = entry(name);
      s.count++;
      if (shirt.year && !s.years.includes(shirt.year)) s.years.push(shirt.year);
      if (s.thumbs.length < 4) s.thumbs.push(toSummary(shirt, req.viewerId).thumb);
    }
  for (const doc of await Sponsor.find({ owner }).lean()) {
    // sem nenhuma camisa que a visita possa ver, nem o nome aparece
    if (!list.has(doc.slug) && owner !== req.viewerId) continue;
    Object.assign(entry(doc.name), { name: doc.name, text: doc.text, told: !!(doc.text || doc.story || doc.media.length) });
  }
  return [...list.values()].sort((a, b) => (a.years[0] ?? 9999) - (b.years[0] ?? 9999) || a.name.localeCompare(b.name, 'pt-BR'));
}

export async function sponsorOf(owner: string, key: string, req: Request) {
  const person = await User.findById(owner, 'name avatar').lean();
  if (!person) throw notFound('Usuário não encontrado.');
  const found = (await sponsored(owner, req)).filter(({ names }) => names.some((n) => slug(n) === key));
  const isMine = !!req.viewerId && owner === req.viewerId;
  const doc = await Sponsor.findOne({ owner, slug: key }).lean();
  if (!found.length && !(isMine && doc)) throw notFound('Patrocinador não encontrado.');
  return {
    sponsor: {
      slug: key,
      name: doc?.name ?? found[0].names.find((n) => slug(n) === key)!,
      text: doc?.text ?? '',
      story: doc?.story ?? '',
      media: (doc?.media ?? []).map(toMedia),
      saved: isMine && !!doc,
      isMine,
    },
    owner: toPerson(person),
    shirts: found.map(({ shirt }) => toSummary(shirt, req.viewerId)),
  };
}

export const sponsorsRouter = Router();
sponsorsRouter.use(requireAuth);

const SponsorBody = StoryBody.partial().extend({ name: text(80).min(1, 'Informe o nome do patrocinador.') });

/** Cadastra ou atualiza. O endereço sai do nome, então ele só pode mudar em acento e maiúscula. */
sponsorsRouter.put('/:slug', async (req, res) => {
  const data = SponsorBody.parse(req.body);
  const key = req.params.slug;
  if (!slug(data.name) || slug(data.name) !== key) throw badRequest('Esse nome não corresponde a este patrocinador.');
  if (data.name.includes(',')) throw badRequest('Cadastre um patrocinador por vez, sem vírgula.');
  const old = await Sponsor.findOne({ owner: req.userId, slug: key }).lean();
  if (!old && (await Sponsor.countDocuments({ owner: req.userId })) >= 300) throw badRequest('São no máximo 300 patrocinadores.');
  const before = roomPhotos([old ?? { media: [] }]);
  const after = data.media ? roomPhotos([data as { media: NonNullable<typeof data.media> }]) : before;
  const added = after.filter((url) => !before.includes(url));
  await assertFreshImages(req.userId, added);
  await Sponsor.updateOne({ owner: req.userId, slug: key }, { $set: data }, { upsert: true, runValidators: true });
  await attachImages(added);
  await discardImages(before.filter((url) => !after.includes(url)));
  res.json({ slug: key });
});

/** Apaga a história; as camisas continuam com o nome na ficha. */
sponsorsRouter.delete('/:slug', async (req, res) => {
  const doc = await Sponsor.findOneAndDelete({ owner: req.userId, slug: req.params.slug });
  if (!doc) throw notFound('Patrocinador não encontrado.');
  await discardImages(roomPhotos([doc]));
  res.status(204).end();
});
