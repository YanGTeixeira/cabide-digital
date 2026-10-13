import type { ChatMessage, Comment, Conversation, FeedPost, NewShirtInput, PublicUser, Shirt, User } from '@/types';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:4000/api';
const TOKEN_KEY = 'cabide:token';

export function getToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}
export function setToken(token: string | null): void {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}

class ApiError extends Error {
  constructor(message: string, public status: number) {
    super(message);
  }
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getToken();
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(`${API_URL}${path}`, { ...options, headers: { ...headers, ...(options.headers || {}) } });

  if (res.status === 204) return undefined as T;

  let body: any = null;
  try {
    body = await res.json();
  } catch {
    // resposta sem corpo (ex: erro de rede antes de chegar no servidor)
  }

  if (!res.ok) {
    throw new ApiError(body?.error || `Erro ${res.status}`, res.status);
  }
  return body as T;
}

// ---------- auth ----------
export function register(name: string, email: string, password: string) {
  return request<{ token: string; user: User }>('/auth/register', {
    method: 'POST',
    body: JSON.stringify({ name, email, password }),
  });
}
export function login(email: string, password: string) {
  return request<{ token: string; user: User }>('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  });
}
export function fetchMe() {
  return request<{ user: User }>('/auth/me');
}

// ---------- profile ----------
export function updateProfile(patch: Partial<Pick<User, 'name' | 'age' | 'location' | 'bio' | 'teams' | 'avatar'>>) {
  return request<{ user: User }>('/profile', { method: 'PUT', body: JSON.stringify(patch) });
}

// ---------- shirts ----------
export function fetchShirts() {
  return request<{ shirts: Shirt[] }>('/shirts');
}
export function createShirt(input: NewShirtInput) {
  return request<{ shirt: Shirt }>('/shirts', { method: 'POST', body: JSON.stringify(input) });
}
export function updateShirt(id: string, input: NewShirtInput) {
  return request<{ shirt: Shirt }>(`/shirts/${id}`, { method: 'PUT', body: JSON.stringify(input) });
}
export function deleteShirt(id: string) {
  return request<void>(`/shirts/${id}`, { method: 'DELETE' });
}
export function toggleFavorite(id: string) {
  return request<{ shirt: Shirt }>(`/shirts/${id}/favorite`, { method: 'POST' });
}

// ---------- feed ----------
export function fetchFeed(cursor?: string | null) {
  const qs = cursor ? `?cursor=${encodeURIComponent(cursor)}` : '';
  return request<{ posts: FeedPost[]; nextCursor: string | null }>(`/feed${qs}`);
}
export function toggleFeedLike(id: string) {
  return request<{ likeCount: number; likedByMe: boolean }>(`/feed/${id}/like`, { method: 'POST' });
}
export function fetchFeedPostDetail(id: string) {
  return request<{ shirt: Shirt; ownerId: string; ownerName: string; ownerAvatar: string | null }>(`/feed/${id}`);
}

// ---------- comments (funciona pra qualquer camisa visível — sua, de outro usuário, ou do feed) ----------
export function fetchComments(shirtId: string) {
  return request<{ comments: Comment[] }>(`/shirts/${shirtId}/comments`);
}
export function postComment(shirtId: string, text: string) {
  return request<{ comment: Comment; commentCount: number }>(`/shirts/${shirtId}/comments`, {
    method: 'POST',
    body: JSON.stringify({ text }),
  });
}
export function deleteComment(shirtId: string, commentId: string) {
  return request<{ commentCount: number }>(`/shirts/${shirtId}/comments/${commentId}`, { method: 'DELETE' });
}

// ---------- other users (perfil público) ----------
export function fetchPublicUser(id: string) {
  return request<{ user: PublicUser }>(`/users/${id}`);
}
export function fetchPublicShirts(id: string) {
  return request<{ shirts: Shirt[] }>(`/users/${id}/shirts`);
}

// ---------- mensagens privadas ----------
export function fetchConversations() {
  return request<{ conversations: Conversation[] }>('/messages/conversations');
}
export function fetchThread(userId: string) {
  return request<{ messages: ChatMessage[] }>(`/messages/${userId}`);
}
export function sendMessage(userId: string, text: string) {
  return request<{ message: ChatMessage }>(`/messages/${userId}`, { method: 'POST', body: JSON.stringify({ text }) });
}

export { ApiError };
