import type { Edition, MatchRelation, Rarity, ShirtSummary } from '@/types';

interface Badge {
  id: BadgeId;
  icon: string;
  check: (shirts: ShirtSummary[]) => boolean;
}
type BadgeId = 'primeira' | 'dez' | 'cinquenta' | 'cem' | 'raiz' | 'reliquias' | 'goleirao' | 'completo';

export const SHIRT_POINTS: [number, number][] = [
  [38, 0], [62, 0], [70, 7], [96, 24], [84, 34], [76, 26],
  [78, 100], [22, 100], [24, 26], [16, 34], [4, 24], [30, 7],
];

/** A escolhida pelo dono; sem escolha, pelo ano. Réplica e retrô não ficam raras pelo ano que imitam. */
export function getRarity({ rarity, edition, year }: Pick<ShirtSummary, 'year' | 'edition' | 'rarity'>): Rarity {
  if (rarity) return rarity;
  if (!year || edition === 'retro' || edition === 'replica') return 'Comum';
  if (year < 1990) return 'Lendária';
  if (year < 2000) return 'Muito rara';
  if (year < 2015) return 'Rara';
  return 'Comum';
}

function hasCompleteKit(list: ShirtSummary[]): boolean {
  const groups = new Map<string, Set<string>>();
  list.forEach((s) => {
    const key = `${s.team || '?'}|${s.year ?? '?'}`;
    if (!groups.has(key)) groups.set(key, new Set());
    groups.get(key)!.add(s.type);
  });
  return Array.from(groups.values()).some(
    (set) => set.has('Primeira camisa') && set.has('Segunda camisa') && set.has('Terceira camisa')
  );
}

export function computeXP(shirts: ShirtSummary[]): number {
  return shirts.length * 10 + shirts.filter((s) => s.favorite).length * 1;
}

export function computeLevel(xp: number, perLevel = 40) {
  return { level: Math.floor(xp / perLevel) + 1, into: xp % perLevel, needed: perLevel };
}

export const BADGES: Badge[] = [
  { id: 'primeira', icon: 'shirt', check: (s) => s.length >= 1 },
  { id: 'dez', icon: 'box', check: (s) => s.length >= 10 },
  { id: 'cinquenta', icon: 'archive', check: (s) => s.length >= 50 },
  { id: 'cem', icon: 'building', check: (s) => s.length >= 100 },
  { id: 'raiz', icon: 'leaf', check: (s) => s.some((x) => !!x.year && x.year < 1990) },
  { id: 'reliquias', icon: 'gem', check: (s) => s.some((x) => getRarity(x) === 'Lendária') },
  { id: 'goleirao', icon: 'shield', check: (s) => s.filter((x) => x.type === 'Camisa de goleiro').length >= 3 },
  { id: 'completo', icon: 'layers', check: hasCompleteKit },
];

export const SHIRT_TYPES = ['Primeira camisa', 'Segunda camisa', 'Terceira camisa', 'Camisa de goleiro', 'Especial', 'Outros'] as const;
export const SHIRT_MODELS = ['Manga curta', 'Manga longa', 'Regata', 'Bermuda', 'Outros'] as const;
export const RARITIES: Rarity[] = ['Comum', 'Rara', 'Muito rara', 'Lendária'];
export const EDITIONS: Exclude<Edition, ''>[] = ['original', 'retro', 'replica'];
export const MATCH_RELATIONS: MatchRelation[] = ['worn', 'prepared', 'attended', 'related'];
