import type { ShirtSummary, Wall } from '@/types';
import type { TKey } from '@/i18n/translations';

export const WALLS: Record<Wall, { color: string; dark: boolean }> = {
  white: { color: '#d9d6cf', dark: false },
  blue: { color: '#24507f', dark: true },
  green: { color: '#2a5444', dark: true },
  burgundy: { color: '#6a2438', dark: true },
  graphite: { color: '#383c42', dark: true },
};
export const MAX_ROOM = 60;

export const oldestFirst = (a: ShirtSummary, b: ShirtSummary) => (a.year ?? 9999) - (b.year ?? 9999);

type T = (key: TKey, params?: Record<string, string | number>) => string;
/** Salas que a coleção já tem prontas: o que se repete nela vira tema. */
export function suggestRooms(shirts: ShirtSummary[], t: T) {
  const by = (of: (s: ShirtSummary) => string) => {
    const groups = new Map<string, ShirtSummary[]>();
    for (const s of shirts) if (of(s)) groups.set(of(s), [...(groups.get(of(s)) ?? []), s]);
    return [...groups].filter(([, list]) => list.length >= 3).sort((a, b) => b[1].length - a[1].length);
  };
  const decades = by((s) => (s.year ? String(Math.floor(s.year / 10) * 10) : '')).sort((a, b) => a[0].localeCompare(b[0]));
  return [
    { name: t('filter.signed'), shirts: shirts.filter((s) => s.signers.length) },
    { name: t('filter.withMatch'), shirts: shirts.filter((s) => s.matchCount) },
    { name: t('collection.favorites'), shirts: shirts.filter((s) => s.favorite) },
    { name: t('rooms.keepers'), shirts: shirts.filter((s) => s.type === 'Camisa de goleiro') },
    ...decades.map(([n, list]) => ({ name: t('filter.decadeValue', { n }), shirts: list })),
    ...by((s) => s.maker).slice(0, 3).map(([name, list]) => ({ name, shirts: list })),
  ]
    .filter((s) => s.shirts.length)
    .map((s) => ({ ...s, shirts: [...s.shirts].sort(oldestFirst).slice(0, MAX_ROOM) }));
}
