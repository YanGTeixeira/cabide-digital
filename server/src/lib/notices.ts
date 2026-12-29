import type { Types } from 'mongoose';
import { Block, blockedIdsOf } from '../models/Block.js';
import { Comment } from '../models/Comment.js';
import { Deal, other, type DealDoc, type DealEvent, type Seat } from '../models/Deal.js';
import { friendIdsOf } from '../models/Friendship.js';
import { Notice, type NoticeDoc } from '../models/Notice.js';
import { Post } from '../models/Post.js';
import { Shirt, visibleTo, type ShirtDoc } from '../models/Shirt.js';
import { User, toPerson } from '../models/User.js';
import { Wish, type WishDoc } from '../models/Wish.js';
import { thumbUrl } from './storage.js';
import { slug } from './text.js';

type Id = Types.ObjectId | string;
type Wanted = Pick<WishDoc, '_id' | 'owner' | 'team' | 'year' | 'type'>;
type Had = Pick<ShirtDoc, '_id' | 'owner' | 'team' | 'year' | 'type' | 'visibility'>;
const MATCH_FIELDS = 'owner team year type visibility';

/** Sem ano na lista, serve qualquer ano; com "Outros", qualquer modelo. */
export const satisfies = (s: Pick<Had, 'team' | 'year' | 'type'>, w: Pick<Wanted, 'team' | 'year' | 'type'>) =>
  !!slug(s.team) && slug(s.team) === slug(w.team) && (w.year == null || w.year === s.year) && (w.type === 'Outros' || w.type === s.type);

/** Os jeitos como esses times estão escritos numa coleção ("Avaí", "avai"). */
async function spellings(source: typeof Shirt | typeof Wish, teams: string[]) {
  const wanted = new Set(teams.map(slug).filter(Boolean));
  if (!wanted.size) return [];
  const all: string[] = await (source as typeof Shirt).distinct('team');
  return all.filter((team) => wanted.has(slug(team)));
}

const openTo = (visibility: string | undefined, friend: boolean) => visibility !== 'private' && (visibility !== 'friends' || friend);

/** Avisar é um extra: se falhar, o que a pessoa fez continua valendo. */
const quietly =
  <A extends unknown[]>(work: (...args: A) => Promise<void>) =>
  (...args: A) =>
    work(...args).catch((err) => console.error('[avisos]', err instanceof Error ? err.message : err));

type News = { to: Id; from: Id; kind: NoticeDoc['kind']; shirt?: Id; post?: Id; wish?: Id; comment?: Id; deal?: Id; event?: DealEvent; step?: string };
async function send(news: News[]) {
  const everyone = news.filter((n) => String(n.to) !== String(n.from));
  if (!everyone.length) return;
  const people = everyone.flatMap((n) => [n.to, n.from]);
  const apart = new Set((await Block.find({ by: { $in: people }, who: { $in: people } }).lean()).flatMap((b) => [`${b.by}:${b.who}`, `${b.who}:${b.by}`]));
  // o que já foi combinado segue mesmo com bloqueio, então a negociação continua avisando
  const others = everyone.filter((n) => n.kind === 'deal' || !apart.has(`${n.to}:${n.from}`));
  if (!others.length) return;
  await Notice.bulkWrite(
    others.map(({ step, ...n }) => {
      const key = [n.kind, n.to, n.from, n.shirt, n.wish, n.comment, ...(n.post ? ['post', n.post] : []), ...(n.deal ? [n.deal, n.event, step] : [])].map((v) => (v ? String(v) : '')).join(':');
      return { updateOne: { filter: { key }, update: { $setOnInsert: { ...n, key, read: false } }, upsert: true } };
    }) as Parameters<typeof Notice.bulkWrite>[0],
    { ordered: false }
  );
}

/** Os dois lados de um encontro. Cada um só sabe do outro se a camisa, ou a lista, estiver aberta para ele. */
function sidesOf(w: Wanted, s: Had, wishVisibility: string | undefined, friend: boolean): News[] {
  return [
    ...(openTo(s.visibility, friend) ? [{ to: w.owner, from: s.owner, kind: 'found' as const, shirt: s._id, wish: w._id }] : []),
    ...(openTo(wishVisibility, friend) ? [{ to: s.owner, from: w.owner, kind: 'wanted' as const, shirt: s._id, wish: w._id }] : []),
  ];
}

export const tellShirtSaved = quietly(async (shirt: Had) => {
  const wishes = (await Wish.find({ owner: { $ne: shirt.owner }, team: { $in: await spellings(Wish as never, [shirt.team]) } }).lean()).filter((w) => satisfies(shirt, w));
  if (!wishes.length) return;
  const [friends, owners] = await Promise.all([friendIdsOf(String(shirt.owner)), User.find({ _id: { $in: wishes.map((w) => w.owner) } }, 'wishVisibility').lean()]);
  const friendly = new Set(friends.map(String));
  const lists = new Map(owners.map((u) => [String(u._id), u.wishVisibility]));
  const news = wishes.filter((w) => lists.has(String(w.owner))).flatMap((w) => sidesOf(w, shirt, lists.get(String(w.owner)), friendly.has(String(w.owner))));
  // quem tem vários pedidos que servem recebe um aviso só
  await send([...new Map(news.map((n) => [`${n.kind}${n.to}${n.from}`, n])).values()]);
});

export const tellWishSaved = quietly(async (wish: Wanted) => {
  const shirts = (await Shirt.find({ owner: { $ne: wish.owner }, team: { $in: await spellings(Shirt, [wish.team]) } }, MATCH_FIELDS).sort({ _id: -1 }).lean()).filter((s) => satisfies(s, wish));
  if (!shirts.length) return;
  const [friends, owner] = await Promise.all([friendIdsOf(String(wish.owner)), User.findById(wish.owner, 'wishVisibility').lean()]);
  const friendly = new Set(friends.map(String));
  const isOpen = (s: Had) => openTo(s.visibility, friendly.has(String(s.owner)));
  // "qualquer camisa do Avaí" serve em dezenas: um aviso por pessoa, de preferência com uma camisa que os dois veem
  const one = new Map<string, Had>();
  for (const s of [...shirts.filter(isOpen), ...shirts.filter((s) => !isOpen(s))]) if (!one.has(String(s.owner))) one.set(String(s.owner), s);
  await send([...one.values()].flatMap((s) => sidesOf(wish, s, owner?.wishVisibility, friendly.has(String(s.owner)))));
});

type Target = { _id: Id; owner: Id };
export const tellLike = quietly((from: string, { shirt, post }: { shirt?: Target; post?: Target }) =>
  send([{ to: (shirt ?? post)!.owner, from, kind: 'like', ...(shirt ? { shirt: shirt._id } : { post: post!._id }) }])
);

export const tellComment = quietly(async (from: string, on: 'shirt' | 'post', target: Target, comment: Id) => {
  const before = await Comment.distinct('author', { [on]: target._id });
  const about = { from, [on]: target._id, comment };
  await send([{ to: target.owner, kind: 'comment', ...about }, ...before.filter((id) => String(id) !== String(target.owner)).map((to) => ({ to, kind: 'reply' as const, ...about }))]);
});

export const tellFriend = quietly((from: string, to: string) => send([{ to, from, kind: 'friend' }]));

/** Cada passo avisa uma vez; `step` distingue passos iguais, como duas contrapropostas. */
export const tellDeal = quietly((d: DealDoc, by: Seat, event: DealEvent) => send([{ to: d[other(by)], from: d[by], kind: 'deal', deal: d._id, event, step: String(Date.now()) }]));

const LIMIT = 100;
/**
 * Os avisos que ainda fazem sentido. O que mudou depois (camisa que ficou privada, curtida desfeita,
 * lista fechada, comentário apagado) some na leitura, e volta sem avisar de novo se for desfeito.
 */
export async function noticesOf(userId: string, unreadOnly = false) {
  const blocked = await blockedIdsOf(userId);
  const rows = await Notice.find({ to: userId, ...(unreadOnly && { read: false }), ...(blocked.length && { $or: [{ kind: 'deal' }, { from: { $nin: blocked } }] }) }).sort({ _id: -1 }).limit(LIMIT).lean();
  if (!rows.length) return [];
  const ids = (field: 'from' | 'shirt' | 'post' | 'wish' | 'comment' | 'deal') => rows.map((r) => r[field]).filter((id) => id);
  const viewer = { userId, viewAs: null };
  const [people, shirts, wishes, comments, friends, deals, posts] = await Promise.all([
    User.find({ _id: { $in: ids('from') } }, 'name avatar wishVisibility').lean(),
    Shirt.find({ $and: [{ _id: { $in: ids('shirt') } }, await visibleTo(viewer)] }, `${MATCH_FIELDS} name front status price likedBy`).lean(),
    Wish.find({ _id: { $in: ids('wish') } }).lean(),
    Comment.find({ _id: { $in: ids('comment') } }, 'text').lean(),
    friendIdsOf(userId),
    Deal.find({ _id: { $in: ids('deal') } }, '_id').lean(),
    Post.find({ $and: [{ _id: { $in: ids('post') } }, await visibleTo(viewer)] }, 'text photos likedBy').lean(),
  ]);
  const by = <T extends { _id: Types.ObjectId }>(list: T[]) => new Map(list.map((d) => [String(d._id), d]));
  const [person, shirt, wish, comment] = [by(people), by(shirts), by(wishes), by(comments)];
  const friendly = new Set(friends.map(String));
  const deal = by(deals);
  const post = by(posts);

  const seen = new Set<string>(); // a mesma camisa pode servir a dois pedidos
  return rows.flatMap((r) => {
    const from = person.get(String(r.from));
    const s = shirt.get(String(r.shirt));
    const w = wish.get(String(r.wish));
    const c = comment.get(String(r.comment));
    const p = post.get(String(r.post));
    const holds = {
      found: () => s && w && satisfies(s, w),
      wanted: () => s && w && satisfies(s, w) && openTo(from?.wishVisibility, friendly.has(String(r.from))),
      like: () => (s ?? p)?.likedBy?.some((id) => String(id) === String(r.from)),
      comment: () => (s || p) && c,
      reply: () => (s || p) && c,
      friend: () => friendly.has(String(r.from)),
      deal: () => deal.has(String(r.deal)),
    }[r.kind]();
    if (!from || !holds) return [];
    if (r.wish) {
      const same = `${r.kind}${r.from}${r.shirt}`;
      if (seen.has(same)) return [];
      seen.add(same);
    }
    return [{
      id: String(r._id),
      kind: r.kind,
      from: toPerson(from),
      shirt: s ? { id: String(s._id), name: s.name, year: s.year ?? null, team: s.team, thumb: thumbUrl(s.front), status: s.status, price: s.price ?? null } : null,
      post: p ? { id: String(p._id), text: p.text.slice(0, 90), thumb: thumbUrl(p.photos[0] ?? null) } : null,
      text: c?.text ?? '',
      deal: r.deal ? String(r.deal) : null,
      event: r.event ?? null,
      read: r.read,
      createdAt: r.createdAt.getTime(),
    }];
  });
}

const SHOWN = 4;
/** Para cada camisa que a pessoa procura, quem já tem uma que ela pode ver. */
export async function whoHas(userId: string) {
  const wishes = await Wish.find({ owner: userId }).lean();
  const teams = await spellings(Shirt, wishes.map((w) => w.team));
  const shirts = teams.length
    ? await Shirt.find({ $and: [{ owner: { $ne: userId }, team: { $in: teams } }, await visibleTo({ userId, viewAs: null })] }, `${MATCH_FIELDS} name front status price`)
        .sort({ _id: -1 })
        .populate('owner', 'name avatar')
        .lean()
    : [];
  return Object.fromEntries(
    wishes.map((w) => {
      const match = shirts.filter((s) => (s.owner as any)?._id && satisfies(s, w));
      // primeiro as que já estão à venda ou para troca
      match.sort((a, b) => +(a.status === 'colecao') - +(b.status === 'colecao'));
      return [String(w._id), { total: match.length, shirts: match.slice(0, SHOWN).map((s) => ({ id: String(s._id), name: s.name, thumb: thumbUrl(s.front), status: s.status, owner: toPerson(s.owner) })) }];
    })
  );
}
