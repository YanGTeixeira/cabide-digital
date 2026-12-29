const AVATAR_COLORS = ['#8a5a14', '#2b5fa8', '#9b2f45', '#1f7a55', '#6b4aa0', '#1d7585', '#9a4a1f', '#4b5d6b'];

export function avatarColor(id: string) {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
  return AVATAR_COLORS[h % AVATAR_COLORS.length];
}

export function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return parts.slice(0, 2).map((p) => p[0]).join('').toUpperCase();
}

export const formatPrice = (value: number, locale: string) =>
  new Intl.NumberFormat(locale, { style: 'currency', currency: 'BRL', maximumFractionDigits: value % 1 ? 2 : 0 }).format(value);

const UNITS: [Intl.RelativeTimeFormatUnit, number][] = [['year', 31_536_000], ['month', 2_592_000], ['day', 86_400], ['hour', 3600], ['minute', 60]];

export function timeAgo(ts: number, locale: string) {
  const seconds = (Date.now() - ts) / 1000;
  const format = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' });
  for (const [unit, size] of UNITS) {
    if (seconds >= size) return format.format(-Math.floor(seconds / size), unit);
  }
  return format.format(0, 'second');
}

export const formatDateTime = (ts: number, locale: string) =>
  new Date(ts).toLocaleString(locale, { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });

/** "hoje", "ontem" ou a data: separa os dias de uma conversa. */
export function dayLabel(ts: number, locale: string) {
  const date = new Date(ts);
  const midnight = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const days = Math.round((midnight(new Date()) - midnight(date)) / 86_400_000);
  if (days <= 1) return new Intl.RelativeTimeFormat(locale, { numeric: 'auto' }).format(-days, 'day');
  const sameYear = date.getFullYear() === new Date().getFullYear();
  return date.toLocaleDateString(locale, { day: 'numeric', month: 'long', ...(!sameYear && { year: 'numeric' }) });
}
export const formatTime = (ts: number, locale: string) => new Date(ts).toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' });

export const splitList = (text: string) => text.split(',').map((v) => v.trim()).filter(Boolean);

/** Pra busca: ignora maiúsculas e acentos ("gremio" encontra "Grêmio"). */
export const normalize = (text: string) => text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();

/** O mesmo endereço que o servidor usa pra jogadores: "Marquinhos Santos" vira "marquinhos-santos". */
export const slug = (text: string) => normalize(text).replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '');

/** "13/05/2012", "05/2012" ou "2012" viram 2012-05-13, 2012-05 e 2012; o resto devolve null. */
export function parsePartialDate(text: string): string | null {
  const parts = text.trim().split(/[/.\-\s]+/).filter(Boolean);
  if (!parts.length) return '';
  if (parts.length > 3 || !/^\d{4}$/.test(parts[parts.length - 1]) || !parts.slice(0, -1).every((p) => /^\d{1,2}$/.test(p))) return null;
  const [y, m = 1, d = 1] = parts.reverse().map(Number);
  const date = new Date(y, m - 1, d); // 31/02 viraria março
  if (y < 1860 || y > 2100 || date.getMonth() !== m - 1 || date.getDate() !== d) return null;
  return parts.map((p) => p.padStart(2, '0')).join('-');
}
/** O caminho de volta, pra editar. */
export const partialDateText = (iso: string) => iso.split('-').reverse().join('/');

export function formatPartialDate(iso: string, locale: string) {
  const [y, m, d] = iso.split('-').map(Number);
  if (!m) return iso;
  return new Date(y, m - 1, d || 1).toLocaleDateString(locale, { year: 'numeric', month: 'long', ...(d && { day: 'numeric' }) });
}
