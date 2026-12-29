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

export const splitList = (text: string) => text.split(',').map((v) => v.trim()).filter(Boolean);

/** Pra busca: ignora maiúsculas e acentos ("gremio" encontra "Grêmio"). */
export const normalize = (text: string) => text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
