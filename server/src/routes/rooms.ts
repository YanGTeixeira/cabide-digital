import { Router, type Request } from 'express';
import { z } from 'zod';
import { assertFreshImages, attachImages, discardImages } from '../models/Image.js';
import { ROOM_WALL, Room, roomPhotos, type RoomDoc, type RoomMedia } from '../models/Room.js';
import { SHIRT_VISIBILITY, SUMMARY_PROJECTION, Shirt, toSummary, visibleTo } from '../models/Shirt.js';
import { toPerson } from '../models/User.js';
import { allowGuest, requireAuth } from '../middleware/auth.js';
import { badRequest, notFound } from '../lib/errors.js';
import { UPLOAD_PREFIX, thumbUrl } from '../lib/storage.js';
import { slug, text } from '../lib/text.js';
import { History, TROPHY_LEVEL } from '../models/History.js';

export const roomsRouter = Router();

const id = z.string().regex(/^[0-9a-f]{24}$/i, 'Camisa inválida.');
const RoomFields = z.object({
  name: text(80).min(1, 'Dê um nome para a sala.'),
  text: text(1500),
  wall: z.enum(ROOM_WALL),
  visibility: z.enum(SHIRT_VISIBILITY),
  items: z
    .array(z.object({ shirt: id, text: text(600).default(''), cup: z.boolean().optional() }))
    .max(60, 'São no máximo 60 camisas por sala.')
    .refine((list) => new Set(list.map((i) => i.shirt)).size === list.length, 'A mesma camisa aparece duas vezes.'),
});
const MediaBody = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('photo'), url: z.string().startsWith(UPLOAD_PREFIX, 'Foto inválida.'), caption: text(300).default('') }),
  z.object({ kind: z.literal('link'), url: z.url({ protocol: /^https?$/, error: 'Cole um link completo, começando com https://.' }).max(600), caption: text(300).default('') }),
]);
/** Texto curto, história, fotos e links: serve pras camisas de uma sala e pros patrocinadores. */
export const StoryBody = z.object({
  text: text(600),
  story: text(6000),
  media: z
    .array(MediaBody)
    .max(24, 'São no máximo 24 fotos e links por camisa.')
    .refine((list) => new Set(list.map((m) => m.url)).size === list.length, 'A mesma foto ou link aparece duas vezes.'),
});
export const toMedia = (m: RoomMedia) => ({ ...m, thumb: m.kind === 'photo' ? thumbUrl(m.url) : null });
const CreateBody = RoomFields.partial().required({ name: true });

async function assertOwnShirts(owner: string, items: { shirt: string }[] | undefined) {
  if (items?.length && (await Shirt.countDocuments({ owner, _id: { $in: items.map((i) => i.shirt) } })) !== items.length)
    throw badRequest('Uma das camisas não está mais na sua coleção.');
}

/** Camisas das salas que quem olha pode ver: a sala nunca abre uma camisa reservada. */
async function shirtsOf(rooms: Pick<RoomDoc, 'items'>[], req: Request) {
  const ids = rooms.flatMap((r) => r.items.map((i) => i.shirt));
  const shirts = await Shirt.find({ $and: [{ _id: { $in: ids } }, await visibleTo(req)] }, SUMMARY_PROJECTION).lean();
  return new Map(shirts.map((s) => [s._id.toString(), toSummary(s, req.viewerId)]));
}
type Shirts = Awaited<ReturnType<typeof shirtsOf>>;
const seen = (room: Pick<RoomDoc, 'items'>, shirts: Shirts) => room.items.flatMap((i) => shirts.get(i.shirt.toString()) ?? []);

/** Salas de alguém, na ordem da visita. Sem nada que a visita possa ver, a sala nem aparece. */
export async function roomsOf(owner: string, req: Request) {
  const rooms = await Room.find({ $and: [{ owner }, await visibleTo(req)] })
    .sort({ position: 1, _id: 1 })
    .lean();
  return (await toCards(rooms, req)).filter((r) => r.count || owner === req.viewerId);
}

/** As salas vistas da porta, na ordem recebida. */
export async function toCards(rooms: Pick<RoomDoc, '_id' | 'name' | 'wall' | 'visibility' | 'items'>[], req: Request) {
  const shirts = rooms.length ? await shirtsOf(rooms, req) : new Map();
  return rooms.map((r) => {
    const hung = seen(r, shirts);
    return {
      id: r._id.toString(),
      name: r.name,
      wall: r.wall,
      visibility: r.visibility,
      count: hung.length,
      covers: hung.slice(0, 4).map((s) => ({ thumb: s.thumb, color: s.color })),
    };
  });
}

/** As taças que o time de cada camisa ganhou no ano dela, da mais importante pra menos. */
async function cupsFor(shirts: Shirts) {
  const all = [...shirts.values()].filter((s) => s.team && s.year);
  const won = await History.find({ kind: 'trophy', status: 'approved', slug: { $in: [...new Set(all.map((s) => slug(s.team)))] }, year: { $in: all.map((s) => s.year) } }, 'name level slug year').lean();
  won.sort((a, b) => TROPHY_LEVEL.indexOf(a.level!) - TROPHY_LEVEL.indexOf(b.level!) || a.name.localeCompare(b.name, 'pt-BR'));
  return (shirt: { team: string; year: number | null }) => won.filter((h) => h.year === shirt.year && h.slug === slug(shirt.team)).map((h) => ({ name: h.name, level: h.level }));
}

/** As salas públicas abrem sem login, só com as camisas que também são públicas. */
roomsRouter.get('/:id', allowGuest, async (req, res) => {
  const room = await Room.findOne({ $and: [{ _id: req.params.id }, await visibleTo(req)] })
    .populate('owner', 'name avatar')
    .lean();
  if (!room) throw notFound('Sala não encontrada.');
  const owner = toPerson(room.owner);
  const [shirts, rooms] = [await shirtsOf([room], req), await roomsOf(owner.id, req)];
  const next = rooms[(rooms.findIndex((r) => r.id === room._id.toString()) + 1) % (rooms.length || 1)];
  const cupsOf = await cupsFor(shirts);
  const isMine = !!req.viewerId && owner.id === req.viewerId;
  res.json({
    room: {
      id: room._id.toString(),
      name: room.name,
      text: room.text,
      wall: room.wall,
      visibility: room.visibility,
      isMine,
      items: room.items.flatMap((i) => {
        const shirt = shirts.get(i.shirt.toString());
        if (!shirt) return [];
        const cup = i.cup !== false;
        return [{ shirt, text: i.text, story: i.story ?? '', media: (i.media ?? []).map(toMedia), cup, cups: cup || isMine ? cupsOf(shirt) : [] }];
      }),
    },
    owner,
    next: next && rooms.length > 1 ? { id: next.id, name: next.name, wall: next.wall } : null,
  });
});

// daqui pra baixo, só com login
roomsRouter.use(requireAuth);

const mine = async (req: Request) => {
  const room = await Room.findOne({ _id: req.params.id, owner: req.userId });
  if (!room) throw notFound('Sala não encontrada.');
  return room;
};

roomsRouter.post('/', async (req, res) => {
  const data = CreateBody.parse(req.body);
  await assertOwnShirts(req.userId, data.items);
  const last = await Room.findOne({ owner: req.userId }, 'position').sort({ position: -1 }).lean();
  if ((await Room.countDocuments({ owner: req.userId })) >= 60) throw badRequest('São no máximo 60 salas.');
  const room = await Room.create({ ...data, owner: req.userId, position: (last?.position ?? -1) + 1 });
  res.status(201).json({ id: room.id });
});

const OrderBody = z.object({ ids: z.array(id).max(60) });

roomsRouter.put('/order', async (req, res) => {
  const { ids } = OrderBody.parse(req.body);
  if (ids.length) await Room.bulkWrite(ids.map((_id, position) => ({ updateOne: { filter: { _id, owner: req.userId }, update: { position } } })) as any);
  res.json({ rooms: await roomsOf(req.userId, req) });
});

roomsRouter.put('/:id', async (req, res) => {
  const { items, ...data } = RoomFields.partial().parse(req.body);
  const room = await mine(req);
  await assertOwnShirts(req.userId, items);
  room.set(data);
  const before = roomPhotos(room.items);
  if (items) {
    // o formulário só conhece a plaquinha: a história de quem continua na parede fica
    const old = new Map(room.toObject().items.map((i) => [i.shirt.toString(), i]));
    room.set({ items: items.map((i) => ({ ...old.get(i.shirt), ...i })) });
  }
  await room.save();
  const kept = new Set(roomPhotos(room.items));
  await discardImages(before.filter((url) => !kept.has(url)));
  res.json({ id: room.id });
});

/** A história de uma camisa nesta sala: plaquinha, texto longo, fotos e links. */
roomsRouter.put('/:id/items/:shirt', async (req, res) => {
  const data = StoryBody.parse(req.body);
  const room = await mine(req);
  const item = room.items.find((i) => i.shirt.toString() === req.params.shirt);
  if (!item) throw notFound('Essa camisa não está mais na sala.');
  const before = roomPhotos([item]);
  const after = roomPhotos([data as typeof item]);
  const added = after.filter((url) => !before.includes(url));
  await assertFreshImages(req.userId, added);
  Object.assign(item, data);
  await room.save();
  await attachImages(added);
  await discardImages(before.filter((url) => !after.includes(url)));
  res.json({ id: room.id });
});

/** Desmonta a sala; as camisas continuam na coleção. */
roomsRouter.delete('/:id', async (req, res) => {
  const room = await mine(req);
  await room.deleteOne();
  await discardImages(roomPhotos(room.items));
  res.status(204).end();
});
