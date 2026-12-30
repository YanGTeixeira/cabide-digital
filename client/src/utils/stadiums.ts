import { slug } from '@/utils/format';
import arenas from '@/utils/arenas.json';

export type StadiumModel = 'adolfo-konder' | 'ressacada';
/** Um lado do estádio. As fileiras vão por anel, de baixo para cima. */
export interface ArenaSide {
  rows: number[];
  roof: 'none' | 'part' | 'full';
  /** Cor das cadeiras; nulo é cimento. */
  seats: string | null;
  /** Quanto do lado a arquibancada ocupa, de 0 a 1. */
  wide: number;
  boxes: boolean;
}
/** O que se contou nas fotos de um estádio. Quem monta é `client/src/three/arena.ts`. */
export interface ArenaSpec {
  field: [number, number];
  oval: boolean;
  track: boolean;
  sides: Record<'main' | 'far' | 'endA' | 'endB', ArenaSide | null>;
  /** Fechados entre: principal e fundo A, principal e fundo B, oposto e fundo A, oposto e fundo B. */
  corners: boolean[];
  roof: string;
  wall: string;
  facade: 'open' | 'wall' | 'skin';
  lights: 'towers' | 'roof' | 'none';
  towers: number;
  around: 'city' | 'suburb' | 'green';
}
export interface Known {
  model: StadiumModel | ArenaSpec;
  /** O ano que a página mostra primeiro: aquele de que há mais fotos. */
  show: number;
  /** Desde quando há refletores para acender. */
  lights: number;
}
/** Estádios modelados a partir de fotos, um a um. A construção muda com o ano (`client/src/three/stadium.ts`). */
const MODELS: Record<string, Known> = {
  'adolfo-konder': { model: 'adolfo-konder', show: 1980, lights: 1951 },
  ressacada: { model: 'ressacada', show: 2100, lights: 1986 },
};
const ARENAS = arenas as unknown as Record<string, ArenaSpec>;
export const stadiumOf = (name: string): Known | undefined => {
  const key = slug(name).replace(/^estadio-(da-|do-)?/, '');
  if (MODELS[key]) return MODELS[key];
  const spec = Object.prototype.hasOwnProperty.call(ARENAS, key) ? ARENAS[key] : undefined;
  return spec && { model: spec, show: 2100, lights: spec.lights === 'none' ? Infinity : 0 };
};
