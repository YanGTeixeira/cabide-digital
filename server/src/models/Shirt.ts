import { Schema, model, Types, type QueryFilter } from 'mongoose';
import { canAdjustNeck, model3dStatus, type Photos } from '../lib/model3d.js';
import { hasModel3d, model3dVersion, thumbUrl } from '../lib/storage.js';
import { friendIdsOf } from './Friendship.js';

export const SHIRT_STATUS = ['colecao', 'venda', 'troca'] as const;
export const SHIRT_VISIBILITY = ['public', 'friends', 'private'] as const;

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
  favorite: boolean; // marcação pessoal do dono
  likedBy: Types.ObjectId[]; // curtidas sociais
  commentCount: number;
  createdAt: Date;
}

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
    favorite: { type: Boolean, default: false },
    likedBy: { type: [Schema.Types.ObjectId], ref: 'User', default: [] },
    commentCount: { type: Number, default: 0 },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);
ShirtSchema.index({ owner: 1, _id: -1 });
ShirtSchema.index({ status: 1, _id: -1 });

export const Shirt = model<ShirtDoc>('Shirt', ShirtSchema);

/** Filtro com tudo que `viewerId` pode ver. Toda leitura de camisa alheia passa por aqui. */
export async function visibleTo(viewerId: string): Promise<QueryFilter<ShirtDoc>> {
  return {
    $or: [
      { owner: viewerId },
      // $nin em vez de igualdade: camisas antigas não têm o campo e são públicas
      { visibility: { $nin: ['friends', 'private'] } },
      { visibility: 'friends', owner: { $in: await friendIdsOf(viewerId) } },
    ],
  };
}

export const shirtImages = (s: Pick<ShirtDoc, 'front' | 'back' | 'gallery'>) =>
  [s.front, s.back, ...(s.gallery || [])].filter((u): u is string => !!u);

export const photosOf = (s: Pick<ShirtDoc, '_id' | 'front' | 'back' | 'gallery'>): Photos => ({
  id: s._id.toString(),
  front: s.front,
  back: s.back,
  gallery: [...(s.gallery || [])],
});

/** Versão leve, pra listas: só a miniatura da frente, sem costas nem galeria. */
export function toSummary(s: Omit<ShirtDoc, 'back' | 'gallery'>, viewerId: string) {
  const isMine = (((s.owner as any)?._id ?? s.owner) || '').toString() === viewerId;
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
    visibility: s.visibility || 'public',
    price: s.price ?? null,
    thumb: thumbUrl(s.front),
    color: s.color,
    model3d: hasModel3d(s._id.toString()),
    isMine,
    favorite: isMine && s.favorite, // é pessoal: visitante não vê
    likeCount: s.likedBy?.length || 0,
    likedByMe: !!s.likedBy?.some((id) => id.toString() === viewerId),
    commentCount: s.commentCount || 0,
    createdAt: s.createdAt.getTime(),
  };
}

export function toDetail(s: ShirtDoc, viewerId: string) {
  const id = s._id.toString();
  const summary = toSummary(s, viewerId);
  return {
    ...summary,
    front: s.front,
    back: s.back,
    gallery: s.gallery || [],
    model3dStatus: model3dStatus(id),
    model3dVersion: model3dVersion(id),
    canAdjustNeck: summary.isMine && canAdjustNeck(id),
  };
}

/** Campos que as listas não usam e não precisam sair do banco. */
export const SUMMARY_PROJECTION = { back: 0, gallery: 0 } as const;
