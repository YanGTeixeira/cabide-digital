export type ShirtStatus = 'colecao' | 'venda' | 'troca';

export interface Shirt {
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
  price: string | null;
  front: string | null;
  back: string | null;
  gallery: string[];
  color: string | null;
  favorite: boolean;
  likeCount: number;
  likedByMe: boolean;
  commentCount: number;
  createdAt: number;
}

export type NewShirtInput = Omit<Shirt, 'id' | 'createdAt' | 'favorite' | 'likeCount' | 'likedByMe' | 'commentCount'>;

export interface User {
  id: string;
  name: string;
  email: string;
  age: string;
  location: string;
  bio: string;
  teams: string;
  avatar: string | null;
  createdAt: string;
}

export type PublicUser = Omit<User, 'email'>;

export interface FeedPost {
  price: string;
  status: string;
  id: string;
  ownerId: string;
  ownerName: string;
  ownerAvatar: string | null;
  isMine: boolean;
  name: string;
  team: string;
  year: number | null;
  details: string;
  front: string | null;
  color: string | null;
  likeCount: number;
  likedByMe: boolean;
  commentCount: number;
  createdAt: number;
}

export interface Comment {
  id: string;
  text: string;
  authorId: string;
  authorName: string;
  authorAvatar: string | null;
  isMine: boolean;
  createdAt: number;
}

export interface Badge {
  id: string;
  icon: string;
  label: string;
  check: (shirts: Shirt[]) => boolean;
}

export interface Conversation {
  userId: string;
  userName: string;
  userAvatar: string | null;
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

export type ViewName = 'collection' | 'feed' | 'profile' | 'messages';
export type StatusFilter = 'todas' | ShirtStatus;
export type SortMode = 'recent' | 'year-desc' | 'year-asc' | 'name';
