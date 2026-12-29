import path from 'node:path';
import { Router, type Request } from 'express';
import sharp, { type OverlayOptions } from 'sharp';
import { Room, type RoomDoc } from '../models/Room.js';
import { Shirt, visibleTo } from '../models/Shirt.js';
import { User } from '../models/User.js';
import { Wish } from '../models/Wish.js';
import { notFound } from './errors.js';
import { limiter } from './limits.js';
import { UPLOAD_PREFIX, fetchFile, thumbUrl, uploadDir } from './storage.js';

/**
 * O cartão que aparece quando alguém cola o link de uma camisa, sala ou lista de procuradas no WhatsApp e afins.
 * Quem busca é um robô sem login: só o que é público ganha cartão próprio.
 */
interface Card {
  title: string;
  description: string;
  image: string;
}
const GUEST = { userId: '', viewAs: null, viewerId: '' };
const WIDTH = 1200;
const HEIGHT = 630;
// as mesmas cores de client/src/utils/rooms.ts
const WALLS: Record<RoomDoc['wall'], string> = { white: '#d9d6cf', blue: '#24507f', green: '#2a5444', burgundy: '#6a2438', graphite: '#383c42' };

const shirtOf = async (id: string) => Shirt.findOne({ $and: [{ _id: id }, await visibleTo(GUEST)] }, 'name team year details front color owner').populate<{ owner: { name: string } | null }>('owner', 'name').lean();
async function roomOf(id: string) {
  const room = await Room.findOne({ $and: [{ _id: id }, await visibleTo(GUEST)] }, 'name text wall items owner').populate<{ owner: { name: string } | null }>('owner', 'name').lean();
  if (!room) return null;
  const shirts = await Shirt.find({ $and: [{ _id: { $in: room.items.map((i) => i.shirt) } }, await visibleTo(GUEST)] }, 'front').lean();
  const fronts = new Map(shirts.map((s) => [s._id.toString(), s.front]));
  return { ...room, count: shirts.length, fronts: room.items.flatMap((i) => fronts.get(i.shirt.toString()) ?? []) };
}

async function wantedOf(id: string) {
  const owner = await User.findById(id, 'name wishVisibility').lean();
  if (!owner || (owner.wishVisibility ?? 'public') !== 'public') return null;
  const wishes = await Wish.find({ owner: id }, 'team type year photo').sort({ priority: -1, year: 1, _id: 1 }).lean();
  return wishes.length ? { name: owner.name, wishes, photos: wishes.map((w) => w.photo) } : null;
}

const short = (text: string, max = 180) => {
  const line = text.replace(/\s+/g, ' ').trim();
  return line.length > max ? `${line.slice(0, max - 1).replace(/\s+\S*$/, '')}…` : line;
};
const PAGE = /^\/(camisas|salas|pessoas)\/([0-9a-f]{24})(\/procuradas)?\/?$/i;

async function cardOf(pathname: string): Promise<Card | null> {
  const [, kind, id, wanted] = PAGE.exec(pathname) ?? [];
  if (kind === 'pessoas' && wanted) {
    const list = await wantedOf(id);
    if (!list) return null;
    const names = list.wishes.map((w) => [w.team, w.type === 'Outros' ? '' : w.type.toLowerCase(), w.year].filter(Boolean).join(' '));
    const version = list.photos.slice(0, 4).map((p) => (p ? path.basename(p).slice(0, 4) : '-')).join('');
    return { title: `Camisas que ${list.name} procura`, description: short(`Você tem alguma destas? ${names.join(', ')}.`), image: `/previa/pessoas/${id}.jpg?v=${list.wishes.length}${version}` };
  }
  if (kind === 'camisas' && !wanted) {
    const shirt = await shirtOf(id);
    if (!shirt) return null;
    const facts = [shirt.team, shirt.year].filter(Boolean).join(', ');
    // a foto no endereço: trocou a foto, o aplicativo busca de novo
    const version = path.basename(shirt.front ?? '', '.webp').slice(0, 8);
    return { title: shirt.name, description: short([facts, shirt.details || (shirt.owner ? `Da coleção de ${shirt.owner.name}` : '')].filter(Boolean).join('. ')), image: `/previa/camisas/${id}.jpg?v=${version}` };
  }
  if (kind === 'salas' && !wanted) {
    const room = await roomOf(id);
    if (!room) return null;
    const count = room.count === 1 ? '1 camisa' : `${room.count} camisas`;
    const version = room.fronts.slice(0, 4).map((f) => path.basename(f).slice(0, 4)).join('');
    return { title: room.name, description: short([room.owner && `Museu de ${room.owner.name}, ${count}`, room.text].filter(Boolean).join('. ')), image: `/previa/salas/${id}.jpg?v=${room.wall}${version}` };
  }
  return null;
}

const escape = (text: string) => text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
function origin(req: Request) {
  if (process.env.PUBLIC_URL) return process.env.PUBLIC_URL.replace(/\/$/, '');
  const host = req.get('host') ?? '';
  return `${req.get('x-forwarded-proto') === 'https' ? 'https' : req.protocol}://${/^[\w.:-]+$/.test(host) ? host : 'localhost'}`;
}

/** A página do site com o cartão do endereço pedido. Se algo falhar, a página de sempre: o cartão é um extra. */
export async function withCard(html: string, req: Request): Promise<string> {
  const card = await cardOf(req.path).catch(() => null);
  if (!card) return html;
  const site = origin(req);
  const tags = [
    ['og:type', 'website'],
    ['og:site_name', 'Cabide Digital'],
    ['og:title', card.title],
    ['og:description', card.description],
    ['og:url', site + req.path],
    ['og:image', site + card.image],
    ['og:image:type', 'image/jpeg'],
    ['og:image:width', String(WIDTH)],
    ['og:image:height', String(HEIGHT)],
  ].map(([name, value]) => `<meta property="${name}" content="${escape(value)}" />`);
  tags.push('<meta name="twitter:card" content="summary_large_image" />', `<meta name="description" content="${escape(card.description)}" />`, `<title>${escape(`${card.title} | Cabide Digital`)}</title>`);
  return html
    .replace(/\s*<meta (?:property="og:[^>]*|name="description"[^>]*)>/g, '')
    .replace(/\s*<title>.*?<\/title>/s, '')
    .replace('</head>', () => `  ${tags.join('\n    ')}\n  </head>`);
}

// ——— imagem
async function photo(url: string, width: number, height: number, fit: 'cover' | 'inside') {
  if (!url.startsWith(UPLOAD_PREFIX)) return null;
  const name = path.basename(url);
  if (!(await fetchFile(name))) return null;
  const { data, info } = await sharp(path.join(uploadDir(), name)).resize(width, height, { fit }).toBuffer({ resolveWithObject: true });
  return { input: data, width: info.width, height: info.height };
}
const canvas = (background: string) => sharp({ create: { width: WIDTH, height: HEIGHT, channels: 3, background } });

/** A foto inteira, sobre ela mesma desfocada: serve pra foto em pé, deitada ou quadrada. */
async function shirtImage(front: string, color: string | null) {
  const back = await photo(front, WIDTH, HEIGHT, 'cover');
  const main = await photo(front, WIDTH, HEIGHT, 'inside');
  const layers: OverlayOptions[] = [];
  if (back) layers.push({ input: await sharp(back.input).blur(40).modulate({ brightness: 0.75 }).toBuffer() });
  if (main) layers.push({ input: main.input, gravity: 'centre' });
  return canvas(color ?? '#43535f').composite(layers).jpeg({ quality: 82 }).toBuffer();
}
/** A sala vista da porta, como no perfil: parede, até quatro camisas e o piso. */
async function roomImage(wall: RoomDoc['wall'], fronts: string[]) {
  const [w, h, gap] = [252, 340, 32];
  const photos = (await Promise.all(fronts.slice(0, 4).map((f) => photo(thumbUrl(f)!, w, h, 'cover')))).filter((p) => p !== null);
  const left = Math.round((WIDTH - photos.length * w - (photos.length - 1) * gap) / 2);
  const floor = { input: { create: { width: WIDTH, height: 90, channels: 3 as const, background: '#6d4c33' } }, left: 0, top: HEIGHT - 90 };
  return canvas(WALLS[wall]).composite([floor, ...photos.map((p, i) => ({ input: p.input, left: left + i * (w + gap), top: 100 }))]).jpeg({ quality: 82 }).toBuffer();
}

/** Os lugares guardados no cabide: trilho, moldura tracejada e a foto de referência de quem tem. */
async function wantedImage(photos: (string | null)[]) {
  const [w, h, gap] = [252, 340, 32];
  const shown = photos.slice(0, 4);
  const start = Math.round((WIDTH - shown.length * w - (shown.length - 1) * gap) / 2);
  const at = (i: number) => start + i * (w + gap);
  const images = await Promise.all(shown.map((p) => (p ? photo(thumbUrl(p)!, w, h, 'cover') : null)));
  const places = shown.map((_, i) => {
    const x = at(i), middle = x + w / 2;
    const shirt = images[i] ? '' : `<path transform="translate(${middle - 78} 222) scale(6.5)" d="M8 3 2 6l2 5 3-1v11h10V10l3 1 2-5-6-3a4 4 0 0 1-8 0z" fill="none" stroke="#8a9ba8" stroke-width=".5" stroke-linejoin="round"/>`;
    return `<path d="M${middle - 36} 130 ${middle} 98 ${middle + 36} 130M${middle} 98V84a11 11 0 1 1 11-11" fill="none" stroke="#43535f" stroke-width="5" stroke-linecap="round"/>${shirt}<rect x="${x}" y="130" width="${w}" height="${h}" rx="6" fill="none" stroke="#66798a" stroke-width="5" stroke-dasharray="16 11"/>`;
  });
  const drawing = `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${HEIGHT}"><rect y="54" width="${WIDTH}" height="8" fill="#8a9ba8"/>${places.join('')}</svg>`;
  return canvas('#edf1f4')
    .composite([...images.flatMap((p, i) => (p ? [{ input: p.input, left: at(i), top: 130 }] : [])), { input: Buffer.from(drawing), left: 0, top: 0 }])
    .jpeg({ quality: 82 })
    .toBuffer();
}

export const previewRouter = Router();
previewRouter.use(limiter({ minutes: 1, limit: 60 }));
previewRouter.get(/^\/(camisas|salas|pessoas)\/([0-9a-f]{24})\.jpg$/i, async (req, res) => {
  const [kind, id] = [req.params[0], req.params[1]];
  let image: Buffer | null = null;
  if (kind === 'camisas') {
    const shirt = await shirtOf(id);
    if (shirt?.front) image = await shirtImage(shirt.front, shirt.color);
  } else if (kind === 'pessoas') {
    const list = await wantedOf(id);
    if (list) image = await wantedImage(list.photos);
  } else {
    const room = await roomOf(id);
    if (room) image = await roomImage(room.wall, room.fronts);
  }
  if (!image) throw notFound('Imagem não encontrada.');
  // pouco tempo em cache: quem deixa de ser público some logo
  res.set('Cache-Control', 'public, max-age=3600').type('jpeg').send(image);
});
