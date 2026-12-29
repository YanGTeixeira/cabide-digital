export type ShirtStatus = 'colecao' | 'venda' | 'troca';
export type Visibility = 'public' | 'friends' | 'private';
export type Relationship = 'self' | 'none' | 'friends' | 'outgoing' | 'incoming';

export interface Person {
  id: string;
  name: string;
  avatar: string | null;
}

/** Camisa como vem nas listas: só a miniatura da frente. */
export interface ShirtSummary {
  id: string;
  name: string;
  year: number | null;
  team: string;
  size: string;
  type: string;
  model: string;
  condition: string;
  tags: string;
  details: string;
  status: ShirtStatus;
  visibility: Visibility;
  price: number | null;
  thumb: string | null;
  color: string | null;
  /** Já tem modelo 3D feito a partir das fotos. */
  model3d: boolean;
  isMine: boolean;
  favorite: boolean;
  likeCount: number;
  likedByMe: boolean;
  commentCount: number;
  createdAt: number;
}

export interface Shirt extends ShirtSummary {
  front: string | null;
  back: string | null;
  gallery: string[];
  model3dStatus: 'none' | 'queued' | 'working' | 'ready' | 'failed';
  /** Muda quando o modelo é refeito. */
  model3dVersion: number;
  canAdjustNeck: boolean;
}

export type NeckPoint = [number, number];
/** Foto recortada e os pontos da borda da gola, em pixels dessa foto. */
export interface NeckSide {
  image: string;
  width: number;
  height: number;
  neck: NeckPoint[];
}
export type NeckSides = Partial<Record<'f' | 'b', NeckSide>>;

export type ShirtInput = Pick<
  Shirt,
  | 'name' | 'year' | 'team' | 'size' | 'type' | 'model' | 'condition' | 'tags' | 'details'
  | 'status' | 'visibility' | 'price' | 'front' | 'back' | 'gallery' | 'color'
>;

export interface FeedPost extends ShirtSummary {
  image: string | null;
  owner: Person;
}

export interface PublicUser extends Person {
  age: string;
  location: string;
  bio: string;
  teams: string;
  createdAt: string;
}
export interface User extends PublicUser {
  email: string;
}

export interface Comment {
  id: string;
  text: string;
  author: Person;
  canDelete: boolean;
  createdAt: number;
}

export interface Conversation {
  user: Person;
  lastMessageText: string;
  lastMessageAt: number;
  lastMessageFromMe: boolean;
  unreadCount: number;
}

export interface ChatMessage {
  id: string;
  text: string;
  fromMe: boolean;
  createdAt: number;
}

export interface UploadedImage {
  url: string;
  thumb: string;
  color: string;
}

export type FeedFilter = 'all' | 'friends' | 'venda' | 'troca';
