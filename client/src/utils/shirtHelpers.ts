import type { Badge, Shirt } from '@/types';

export const SHIRT_POINTS: [number, number][] = [
  [38, 0], [62, 0], [70, 7], [96, 24], [84, 34], [76, 26],
  [78, 100], [22, 100], [24, 26], [16, 34], [4, 24], [30, 7],
];

export const SHIRT_CLIP_PATH = `polygon(${SHIRT_POINTS.map(([x, y]) => `${x}% ${y}%`).join(', ')})`;

export function getRarity(shirt: Pick<Shirt, 'year'>): 'Comum' | 'Rara' | 'Muito rara' | 'Lendária' {
  if (!shirt.year) return 'Comum';
  if (shirt.year < 1990) return 'Lendária';
  if (shirt.year < 2000) return 'Muito rara';
  if (shirt.year < 2015) return 'Rara';
  return 'Comum';
}

export const RARITY_VARS: Record<string, string> = {
  Comum: 'var(--rarity-comum)',
  Rara: 'var(--rarity-rara)',
  'Muito rara': 'var(--rarity-muito-rara)',
  Lendária: 'var(--rarity-lendaria)',
};

function hasCompleteKit(list: Shirt[]): boolean {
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

export function computeXP(shirts: Shirt[]): number {
  return shirts.length * 10 + shirts.filter((s) => s.favorite).length * 1;
}

export function computeLevel(xp: number, perLevel = 40) {
  return { level: Math.floor(xp / perLevel) + 1, into: xp % perLevel, needed: perLevel };
}

export const BADGES: Badge[] = [
  { id: 'primeira', icon: 'shirt', label: 'Primeira camisa', check: (s) => s.length >= 1 },
  { id: 'dez', icon: 'box', label: '10 camisas', check: (s) => s.length >= 10 },
  { id: 'cinquenta', icon: 'archive', label: '50 camisas', check: (s) => s.length >= 50 },
  { id: 'cem', icon: 'building', label: '100 camisas', check: (s) => s.length >= 100 },
  { id: 'raiz', icon: 'leaf', label: 'Colecionador Raiz', check: (s) => s.some((x) => !!x.year && x.year < 1990) },
  { id: 'reliquias', icon: 'gem', label: 'Caçador de Relíquias', check: (s) => s.some((x) => getRarity(x) === 'Lendária') },
  { id: 'goleirao', icon: 'shield', label: 'Goleirão', check: (s) => s.filter((x) => x.type === 'Camisa de goleiro').length >= 3 },
  { id: 'completo', icon: 'layers', label: 'Uniforme Completo', check: hasCompleteKit },
];

export const SHIRT_TYPES = ['Primeira camisa', 'Segunda camisa', 'Terceira camisa', 'Camisa de goleiro', 'Especial', 'Outros'];
export const SHIRT_MODELS = ['Manga curta', 'Manga longa', 'Regata', 'Bermuda', 'Outros'];
