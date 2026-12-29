import type {
  ChatMessage, Comment, Conversation, FeedFilter, FeedItem, History, HistoryInput, Match, MatchDetail, MatchInput, MyProposal, SheetInput, NeckPoint, NeckSides, NextRoom, Person, Proposal, PublicUser, Relationship, Room, RoomCard, RoomInput, Shirt, ShirtInput, ShirtSummary, Sponsor, SponsorCard, StoryInput, Team, TeamCard, UploadedImage, User, Visibility, Wish, WishInput, WishMatch, Notice, Post, PostInput, Suggestion, Deal, DealCard, OfferInput, Report, ReportInput, Reputation,
} from '@/types';

import { shrink } from '@/utils/shrink';

const API_URL = (import.meta.env.VITE_API_URL || '/api').replace(/\/$/, '');
const MEDIA_BASE = API_URL.replace(/\/api$/, '');
const TOKEN_KEY = 'cabide:token';

export const getToken = () => localStorage.getItem(TOKEN_KEY);
export function setToken(token: string | null) {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}

/** Endereço completo de uma foto guardada no servidor. */
export const mediaUrl = (path: string) => (path.startsWith('/') ? MEDIA_BASE + path : path);

export class ApiError extends Error {
  constructor(message: string, public status: number, public code: string) {
    super(message);
  }
}

let onSessionExpired = () => {};
export function setSessionExpiredHandler(handler: () => void) {
  onSessionExpired = handler;
}

export type ViewAs = 'public' | 'friends';
let viewAs: ViewAs | null = null;
/** Enquanto ligado, o servidor responde como se quem olha fosse um visitante. */
export function setViewAs(as: ViewAs | null) {
  viewAs = as;
}

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  const headers: Record<string, string> = {};
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  if (viewAs) {
    if (method !== 'GET') throw new ApiError('Você está vendo como visitante.', 0, 'preview');
    headers['X-View-As'] = viewAs;
  }
  const isFile = body instanceof Blob;
  if (body !== undefined) headers['Content-Type'] = isFile ? body.type || 'image/jpeg' : 'application/json';

  let res: Response;
  try {
    res = await fetch(API_URL + path, { method, headers, body: isFile ? body : body === undefined ? undefined : JSON.stringify(body) });
  } catch {
    throw new ApiError('Sem conexão com o servidor.', 0, 'offline');
  }
  if (res.status === 204) return undefined as T;
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    if (res.status === 401 && token && token === getToken()) onSessionExpired();
    // o proxy do Vite responde 5xx sem JSON quando a API está fora do ar
    throw new ApiError(data?.error || `Erro ${res.status}`, res.status, data?.code || (res.status >= 500 ? 'offline' : 'internal'));
  }
  return data as T;
}

const get = <T>(path: string) => request<T>('GET', path);
const post = <T>(path: string, body?: unknown) => request<T>('POST', path, body);
const put = <T>(path: string, body?: unknown) => request<T>('PUT', path, body);
const del = <T = void>(path: string) => request<T>('DELETE', path);

type Session = { token: string; user: User };
type Recovery = { recoveryCode: string };
export const register = (name: string, email: string, password: string) => post<Session & Recovery>('/auth/register', { name, email, password });
export const login = (email: string, password: string) => post<Session>('/auth/login', { email, password });
export const changePassword = (current: string, password: string) => put<Session>('/auth/password', { current, password });
export const recover = (email: string, code: string, password: string) => post<Session & Recovery>('/auth/recover', { email, code, password });
export const renewRecovery = (current: string) => post<{ user: User } & Recovery>('/auth/recovery', { current });
export const deleteAccount = (current: string) => post<void>('/auth/delete-account', { current });
export const fetchMe = () => get<{ user: User }>('/auth/me');

export type ProfilePatch = Partial<Pick<User, 'name' | 'age' | 'location' | 'bio' | 'teams' | 'avatar'>>;
export const updateProfile = (patch: ProfilePatch) => put<{ user: User }>('/profile', patch);

export const uploadImage = async (file: File) => post<UploadedImage>('/images', await shrink(file));

export const fetchShirts = () => get<{ shirts: ShirtSummary[] }>('/shirts');
export const fetchShirt = (id: string) => get<{ shirt: Shirt; owner: Person }>(`/shirts/${id}`);
// a tela guarda o jogo inteiro; o servidor só precisa saber qual é
const toBody = (input: ShirtInput) => ({ ...input, matches: input.matches.map((m) => ({ ...m, match: m.match.id })) });
export const createShirt = (input: ShirtInput) => post<{ shirt: Shirt }>('/shirts', toBody(input));
export const updateShirt = (id: string, input: ShirtInput) => put<{ shirt: Shirt }>(`/shirts/${id}`, toBody(input));
export const patchShirt = (id: string, patch: Partial<Pick<ShirtInput, 'autographs'> & Pick<Shirt, 'points' | 'shareable'>>) => put<{ shirt: Shirt }>(`/shirts/${id}`, patch);
export const shareAllShirts = (shareable: boolean) => put<{ shareable: boolean }>('/shirts/shareable', { shareable });
export const deleteShirt = (id: string) => del(`/shirts/${id}`);
export const rebuildModel3d = (id: string) => post<{ shirt: Shirt }>(`/shirts/${id}/model3d`);
export const fetchNeck = (id: string) => get<{ sides: NeckSides }>(`/shirts/${id}/model3d/neck`);
export const saveNeck = (id: string, necks: Partial<Record<'f' | 'b', NeckPoint[]>>) => put<{ shirt: Shirt }>(`/shirts/${id}/model3d/neck`, necks);
export const setFavorite = (id: string, favorite: boolean) => put<{ favorite: boolean }>(`/shirts/${id}/favorite`, { favorite });
/** Curtir e comentar funcionam igual nas camisas e nas publicações. */
export type Target = 'shirts' | 'posts';
export const setLike = (on: Target, id: string, liked: boolean) => put<{ likeCount: number; likedByMe: boolean }>(`/${on}/${id}/like`, { liked });

export const searchMatches = (q: string) => get<{ matches: Match[] }>(`/matches?q=${encodeURIComponent(q)}`);
export const fetchMatch = (id: string) => get<MatchDetail>(`/matches/${id}`);
export const proposeSheet = (id: string, input: SheetInput) => post<void>(`/matches/${id}/sheet`, input);
export const removeSheet = (id: string) => del(`/matches/${id}/sheet`);
/** Se o jogo já existe, devolve o que está cadastrado. */
export const createMatch = (input: MatchInput) => post<{ match: Match }>('/matches', input);
export const updateMatch = (id: string, input: MatchInput) => put<{ match: Match }>(`/matches/${id}`, input);
export const fetchPlayer = (slug: string) => get<{ name: string; idols: History[]; worn: ShirtSummary[]; signed: ShirtSummary[] }>(`/players/${encodeURIComponent(slug)}`);

export function fetchFeed(filter: FeedFilter, cursor: string | null) {
  const query = new URLSearchParams({ filter, ...(cursor && { cursor }) });
  return get<{ posts: FeedItem[]; nextCursor: string | null }>(`/feed?${query}`);
}

export const fetchPost = (id: string) => get<{ post: Post }>(`/posts/${id}`);
export const createPost = (input: PostInput) => post<{ post: Post }>('/posts', input);
export const deletePost = (id: string) => del(`/posts/${id}`);
export const fetchUserPosts = (userId: string, cursor: string | null) =>
  get<{ posts: Post[]; nextCursor: string | null }>(`/users/${userId}/posts${cursor ? `?cursor=${cursor}` : ''}`);
export const fetchSuggestions = () => get<{ people: Suggestion[] }>('/users/suggestions');

export const fetchComments = (on: Target, id: string) => get<{ comments: Comment[] }>(`/${on}/${id}/comments`);
export const postComment = (on: Target, id: string, text: string) => post<{ comment: Comment }>(`/${on}/${id}/comments`, { text });
export const deleteComment = (on: Target, id: string, comment: string) => del(`/${on}/${id}/comments/${comment}`);

export const searchUsers = (q: string) => get<{ users: Person[] }>(`/users?q=${encodeURIComponent(q)}`);
export const fetchUser = (id: string) => get<{ user: PublicUser; blocked: boolean; relationship: Relationship; reputation: Reputation; counts: { posts: number; friends: number } }>(`/users/${id}`);
export const fetchUserShirts = (id: string) => get<{ shirts: ShirtSummary[] }>(`/users/${id}/shirts`);

export const fetchRooms = (userId: string) => get<{ rooms: RoomCard[] }>(`/users/${userId}/rooms`);
export const fetchRoom = (id: string) => get<{ room: Room; owner: Person; next: NextRoom | null }>(`/rooms/${id}`);
export const createRoom = (input: RoomInput) => post<{ id: string }>('/rooms', input);
export const updateRoom = (id: string, input: RoomInput) => put<{ id: string }>(`/rooms/${id}`, input);
export const saveStory = (room: string, shirt: string, { text, story, media }: StoryInput) =>
  put<{ id: string }>(`/rooms/${room}/items/${shirt}`, { text, story, media: media.map(({ kind, url, caption }) => ({ kind, url, caption })) });
/** `visibility` só vem para o dono. */
export const fetchWishes = (userId: string) => get<{ owner: Person; wishes: Wish[]; visibility: Visibility | null }>(`/users/${userId}/wishes`);
export const createWish = (input: WishInput) => post<{ wish: Wish }>('/wishes', input);
export const updateWish = (id: string, input: WishInput) => put<{ wish: Wish }>(`/wishes/${id}`, input);
export const setWishVisibility = (visibility: Visibility) => put<{ visibility: Visibility }>('/wishes/visibility', { visibility });
export const fetchWishMatches = () => get<{ matches: Record<string, WishMatch> }>('/wishes/matches');
export const deleteWish = (id: string) => del(`/wishes/${id}`);
export const fetchTeams = () => get<{ teams: TeamCard[] }>('/teams');
export const fetchTeam = (slug: string) => get<Team>(`/teams/${encodeURIComponent(slug)}`);
export const fetchCrests = (teams: string) => get<{ crests: History[] }>(`/history/crests?times=${encodeURIComponent(teams)}`);
export const fetchBlocked = () => get<{ people: Person[] }>('/blocks');
export const blockPerson = (id: string) => put<{ blocked: boolean }>(`/blocks/${id}`);
export const unblockPerson = (id: string) => del<{ blocked: boolean }>(`/blocks/${id}`);
export const sendReport = (input: ReportInput) => post<{ ok: true }>('/reports', input);
export const fetchReports = () => get<{ reports: Report[] }>('/reports');
export const solveReport = (id: string, action: 'keep' | 'remove') => put<void>(`/reports/${id}`, { action });

export const fetchProposals = () => get<{ mine: MyProposal[]; waiting: Proposal[] }>('/history/proposals');
/** Quem administra publica na hora; dos outros, vira proposta. */
export const tellHistory = (input: HistoryInput) => post<{ item: History }>('/history', input);
export const approveHistory = (id: string) => put<{ item: History }>(`/history/${id}/approve`, {});
export const refuseHistory = (id: string, reason: string) => put<void>(`/history/${id}/refuse`, { reason });
export const deleteHistory = (id: string) => del(`/history/${id}`);
export const fetchSponsors = (userId: string) => get<{ sponsors: SponsorCard[] }>(`/users/${userId}/sponsors`);
export const fetchSponsor = (userId: string, slug: string) => get<{ sponsor: Sponsor; owner: Person; shirts: ShirtSummary[] }>(`/users/${userId}/sponsors/${encodeURIComponent(slug)}`);
export const saveSponsor = (slug: string, { name, text, story, media }: { name: string } & Partial<StoryInput>) =>
  put<{ slug: string }>(`/sponsors/${encodeURIComponent(slug)}`, { name, text, story, media: media?.map(({ kind, url, caption }) => ({ kind, url, caption })) });
export const deleteSponsor = (slug: string) => del(`/sponsors/${encodeURIComponent(slug)}`);
export const deleteRoom = (id: string) => del(`/rooms/${id}`);
export const orderRooms = (ids: string[]) => put<{ rooms: RoomCard[] }>('/rooms/order', { ids });

export const fetchFriends = () => get<{ friends: Person[]; incoming: Person[]; outgoing: Person[] }>('/friends');
export const addFriend = (id: string) => put<{ relationship: Relationship }>(`/friends/${id}`);
export const removeFriend = (id: string) => del<{ relationship: Relationship }>(`/friends/${id}`);

export const fetchDeals = (person?: string) => get<{ deals: DealCard[] }>(`/deals${person ? `?com=${person}` : ''}`);
export const fetchDeal = (id: string) => get<{ deal: Deal }>(`/deals/${id}`);
export const fetchDealCount = () => get<{ count: number }>('/deals/waiting-count');
export const createDeal = (to: string, offer: OfferInput) => post<{ deal: Deal }>('/deals', { to, ...offer });
export const dealStep = (id: string, step: string, body: object = {}) => put<{ deal: Deal }>(`/deals/${id}/${step}`, body);
export const fetchNotices = () => get<{ notices: Notice[] }>('/notices');
export const fetchNoticeCount = () => get<{ count: number }>('/notices/unread-count');
export const readNotices = (until: string) => put<void>('/notices/read', { until });
export const fetchUnreadCount = () => get<{ count: number }>('/messages/unread-count');
export const fetchConversations = () => get<{ conversations: Conversation[] }>('/messages/conversations');
export const fetchThread = (userId: string, before: string | null) =>
  get<{ messages: ChatMessage[]; hasMore: boolean }>(`/messages/${userId}${before ? `?before=${before}` : ''}`);
export const sendMessage = (userId: string, message: { text: string; photo: string | null }) => post<{ message: ChatMessage }>(`/messages/${userId}`, message);
