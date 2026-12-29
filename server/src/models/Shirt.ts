import { Schema, model, Types, type QueryFilter } from 'mongoose';
import { canAdjustNeck, model3dStatus, type Photos } from '../lib/model3d.js';
import { hasModel3d, model3dVersion, thumbUrl } from '../lib/storage.js';
import { slug } from '../lib/text.js';
import { blockedIdsOf } from './Block.js';
import { friendIdsOf, type Viewer } from './Friendship.js';
import { toMatch, type MatchDoc } from './Match.js';

export const SHIRT_STATUS = ['colecao', 'venda', 'troca'] as const;
export const SHIRT_VISIBILITY = ['public', 'friends', 'private'] as const;

export const SHIRT_EDITION = ['', 'original', 'retro', 'replica'] as const;
export const SHIRT_RARITY = ['', 'Comum', 'Rara', 'Muito rara', 'Lendária'] as const; // vazio: calculada pelo ano
export const MATCH_RELATION = ['worn', 'prepared', 'attended', 'related'] as const;
type Visibility = (typeof SHIRT_VISIBILITY)[number];

export const POINT_KIND = ['detail', 'patch', 'repair', 'label', 'match'] as const;
/** Lugar na camisa, nas medidas do molde 3D: x cresce pra direita de quem olha de frente, y pra baixo. */
export interface Spot {
  side: 'front' | 'back';
  x: number;
  y: number;
}
/** O traço da assinatura, feito pelo dono por cima da tinta: [x, y, milissegundos]. */
export interface Ink {
  strokes: number[][][];
  width: number;
}
export interface Point {
  kind: (typeof POINT_KIND)[number];
  title: string;
  text: string;
  photo: string | null;
  spot: Spot;
}
export interface Autograph {
  signer: string;
  date: string;
  place: string;
  notes: string;
  photo: string | null;
  certificate: string | null;
  spot: Spot | null;
  ink: Ink | null;
}
export interface MatchLink {
  match: Types.ObjectId;
  relation: (typeof MATCH_RELATION)[number];
  notes: string;
}
export interface Provenance {
  from: string; // de quem veio ou onde comprou
  how: string;
  date: string;
  notes: string;
}
/** Partes da ficha com privacidade própria. Nunca abrem mais do que a camisa inteira. */
export interface Privacy {
  provenance: Visibility;
  value: Visibility; // quanto pagou, quanto vale e os recibos
  certificates: Visibility;
}

export interface ShirtDoc {
  _id: Types.ObjectId;
  owner: Types.ObjectId;
  name: string;
  year: number | null;
  team: string;
  size: string;
  type: string;
  garmentModel: string;
  condition: string;
  tags: string;
  details: string;
  status: (typeof SHIRT_STATUS)[number];
  visibility: (typeof SHIRT_VISIBILITY)[number];
  price: number | null;
  front: string | null;
  back: string | null;
  gallery: string[];
  color: string | null;
  edition: (typeof SHIRT_EDITION)[number];
  rarity: (typeof SHIRT_RARITY)[number];
  grade: number | null; // conservação, de 1 a 10
  maker: string;
  sponsors: string;
  player: string;
  number: string;
  people: string[]; // jogador e quem assinou, como endereço: acha as camisas de cada um
  autographs: Autograph[];
  points: Point[];
  matches: MatchLink[];
  provenance: Provenance;
  paid: number | null;
  worth: number | null;
  receipts: string[];
  privacy: Privacy;
  shareable: boolean; // visitante também pode fazer a imagem para stories
  favorite: boolean; // marcação pessoal do dono
  likedBy: Types.ObjectId[]; // curtidas sociais
  commentCount: number;
  deal: Types.ObjectId | null; // negociação que a reservou
  createdAt: Date;
}

const text = { type: String, default: '' };
const Mixed = { type: Schema.Types.Mixed, default: null }; // formato garantido pela rota
const privacy = { type: String, enum: SHIRT_VISIBILITY, default: 'private' };

const ShirtSchema = new Schema<ShirtDoc>(
  {
    owner: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    name: { type: String, required: true, trim: true },
    year: { type: Number, default: null },
    team: { type: String, default: '' },
    size: { type: String, default: '' },
    type: { type: String, default: 'Primeira camisa' },
    garmentModel: { type: String, default: 'Manga curta' },
    condition: { type: String, default: '' },
    tags: { type: String, default: '' },
    details: { type: String, default: '' },
    status: { type: String, enum: SHIRT_STATUS, default: 'colecao' },
    visibility: { type: String, enum: SHIRT_VISIBILITY, default: 'public' },
    price: { type: Number, default: null },
    front: { type: String, default: null },
    back: { type: String, default: null },
    gallery: { type: [String], default: [] },
    color: { type: String, default: null },
    edition: { type: String, enum: SHIRT_EDITION, default: '' },
    rarity: { type: String, enum: SHIRT_RARITY, default: '' },
    grade: { type: Number, default: null },
    maker: text,
    sponsors: text,
    player: text,
    number: text,
    people: { type: [String], default: [], index: true },
    autographs: {
      type: [new Schema<Autograph>({ signer: text, date: text, place: text, notes: text, photo: { type: String, default: null }, certificate: { type: String, default: null }, spot: Mixed, ink: Mixed }, { _id: false })],
      default: [],
    },
    points: { type: [new Schema<Point>({ kind: { type: String, enum: POINT_KIND }, title: text, text, photo: { type: String, default: null }, spot: Mixed }, { _id: false })], default: [] },
    matches: {
      type: [new Schema<MatchLink>({ match: { type: Schema.Types.ObjectId, ref: 'Match', required: true }, relation: { type: String, enum: MATCH_RELATION, default: 'related' }, notes: text }, { _id: false })],
      default: [],
    },
    provenance: { from: text, how: text, date: text, notes: text },
    paid: { type: Number, default: null },
    worth: { type: Number, default: null },
    receipts: { type: [String], default: [] },
    privacy: { provenance: privacy, value: privacy, certificates: privacy },
    shareable: { type: Boolean, default: false },
    favorite: { type: Boolean, default: false },
    likedBy: { type: [Schema.Types.ObjectId], ref: 'User', default: [] },
    commentCount: { type: Number, default: 0 },
    deal: { type: Schema.Types.ObjectId, ref: 'Deal', default: null, index: { sparse: true } },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);
ShirtSchema.index({ owner: 1, _id: -1 });
ShirtSchema.index({ status: 1, _id: -1 });
ShirtSchema.index({ 'matches.match': 1 });
ShirtSchema.pre('save', function () {
  this.people = [...new Set([this.player, ...this.autographs.map((a) => a.signer)].map(slug).filter(Boolean))];
});

export const Shirt = model<ShirtDoc>('Shirt', ShirtSchema);

/**
 * Filtro com tudo que quem lê pode ver, em qualquer coleção com `owner` e `visibility`
 * (camisas e salas). Toda leitura de coisa alheia passa por aqui.
 */
export async function visibleTo({ userId, viewAs }: Viewer): Promise<QueryFilter<Pick<ShirtDoc, 'owner' | 'visibility'>>> {
  const [friends, blocked]: unknown[][] = await Promise.all([friendIdsOf(userId), blockedIdsOf(userId)]);
  if (viewAs === 'friends') friends.push(userId);
  return {
    ...(blocked.length && { owner: { $nin: blocked } }),
    $or: [
      ...(viewAs || !userId ? [] : [{ owner: userId }]),
      // $nin em vez de igualdade: camisas antigas não têm o campo e são públicas
      { visibility: { $nin: ['friends', 'private'] } },
      { visibility: 'friends', owner: { $in: friends } },
    ],
  } as QueryFilter<Pick<ShirtDoc, 'owner' | 'visibility'>>;
}

export const shirtImages = (s: Pick<ShirtDoc, 'front' | 'back' | 'gallery'>) =>
  [s.front, s.back, ...(s.gallery || [])].filter((u): u is string => !!u);

/** Tudo que a camisa guarda: além das fotos dela, as de autógrafos e recibos. */
export const allImages = (s: Pick<ShirtDoc, 'front' | 'back' | 'gallery' | 'autographs' | 'points' | 'receipts'>) => [
  ...shirtImages(s),
  ...(s.autographs || []).flatMap((a) => [a.photo, a.certificate]).filter((u): u is string => !!u),
  ...(s.points || []).map((p) => p.photo).filter((u): u is string => !!u),
  ...(s.receipts || []),
];

/** O que o 3D usa. Fotos de perto de assinaturas e pontos também emprestam detalhe à textura. */
export const photosOf = (s: Pick<ShirtDoc, '_id' | 'front' | 'back' | 'gallery' | 'autographs' | 'points'>): Photos => ({
  id: s._id.toString(),
  front: s.front,
  back: s.back,
  gallery: [...(s.gallery || []), ...[...(s.autographs || []), ...(s.points || [])].map((p) => p.photo).filter((u): u is string => !!u)],
});

/** Versão leve, pra listas: só a miniatura da frente, sem costas nem galeria. */
export function toSummary(s: Omit<ShirtDoc, 'back' | 'gallery' | 'receipts' | 'provenance' | 'sponsors' | 'points' | 'autographs'> & { autographs: { signer: string }[] }, viewerId: string) {
  // sem o primeiro teste, um visitante sem conta seria "dono" de camisa cuja conta sumiu
  const isMine = !!viewerId && (((s.owner as any)?._id ?? s.owner) || '').toString() === viewerId;
  return {
    id: s._id.toString(),
    name: s.name,
    year: s.year ?? null,
    team: s.team,
    size: s.size,
    type: s.type,
    model: s.garmentModel,
    condition: s.condition,
    tags: s.tags,
    details: s.details,
    status: s.status,
    reserved: !!s.deal,
    visibility: s.visibility || 'public',
    price: s.price ?? null,
    thumb: thumbUrl(s.front),
    color: s.color,
    edition: s.edition || '',
    rarity: s.rarity || '',
    grade: s.grade ?? null,
    maker: s.maker || '',
    player: s.player || '',
    number: s.number || '',
    signers: (s.autographs || []).map((a) => a.signer),
    matchCount: s.matches?.length || 0,
    worth: isMine ? (s.worth ?? null) : null, // nas listas, só o dono soma valores
    model3d: hasModel3d(s._id.toString()),
    isMine,
    favorite: isMine && s.favorite, // é pessoal: visitante não vê
    likeCount: s.likedBy?.length || 0,
    likedByMe: !!s.likedBy?.some((id) => id.toString() === viewerId),
    commentCount: s.commentCount || 0,
    createdAt: s.createdAt.getTime(),
  };
}

/**
 * Ficha completa. `friend` diz se quem olha é amigo do dono: sem isso, as partes
 * reservadas saem vazias, como se não tivessem sido preenchidas.
 */
export function toDetail(s: ShirtDoc, viewerId: string, friend = false) {
  const id = s._id.toString();
  const summary = toSummary(s, viewerId);
  // camisas antigas não têm o campo: tudo reservado
  const part = { provenance: s.privacy?.provenance || 'private', value: s.privacy?.value || 'private', certificates: s.privacy?.certificates || 'private' };
  const canSee = (v: string) => summary.isMine || v === 'public' || (v === 'friends' && friend);
  return {
    ...summary,
    front: s.front,
    back: s.back,
    gallery: s.gallery || [],
    sponsors: s.sponsors || '',
    autographs: (s.autographs || []).map(({ signer, date, place, notes, photo, certificate, spot, ink }) => ({
      signer, date, place, notes, photo,
      spot: spot ?? null,
      ink: ink ?? null,
      certificate: canSee(part.certificates) ? certificate : null,
    })),
    points: (s.points || []).map(({ kind, title, text, photo, spot }) => ({ kind, title, text, photo, spot })),
    // jogos precisam vir com populate; um jogo que sumiu não quebra a ficha
    matches: (s.matches || [])
      .filter((m) => (m.match as any)?.home)
      .map((m) => ({ match: toMatch(m.match as unknown as MatchDoc, viewerId), relation: m.relation, notes: m.notes })),
    provenance: canSee(part.provenance) && s.provenance ? { from: s.provenance.from || '', how: s.provenance.how || '', date: s.provenance.date || '', notes: s.provenance.notes || '' } : NO_PROVENANCE,
    paid: canSee(part.value) ? (s.paid ?? null) : null,
    worth: canSee(part.value) ? (s.worth ?? null) : null,
    receipts: canSee(part.value) ? s.receipts || [] : [],
    privacy: summary.isMine ? part : null,
    // quem recebeu a camisa em confiança não ganha um botão pra espalhar
    shareable: !!s.shareable && (summary.isMine || summary.visibility === 'public'),
    model3dStatus: model3dStatus(id),
    model3dVersion: model3dVersion(id),
    canAdjustNeck: summary.isMine && canAdjustNeck(id),
  };
}

const NO_PROVENANCE: Provenance = { from: '', how: '', date: '', notes: '' };

/** Campos que as listas não usam e não precisam sair do banco. */
export const SUMMARY_PROJECTION = { back: 0, gallery: 0, receipts: 0, provenance: 0, sponsors: 0, points: 0, 'autographs.ink': 0 } as const;
