import type { TrophyLevel } from '@/types';
import { slug } from '@/utils/format';

/** Taças modeladas a partir de fotos da entrega. O desenho muda a cada edição, por isso o ano faz parte da chave. */
const REPLICAS = {
  'campeonato-brasileiro-serie-c-1998': 'serie-c-1998',
  'campeonato-catarinense-1975': 'catarinense-1975',
  'campeonato-catarinense-1997': 'catarinense-1997',
  'campeonato-catarinense-2012': 'catarinense-2012',
  'campeonato-catarinense-2019': 'catarinense-2019',
  'campeonato-catarinense-2021': 'catarinense-2021',
  'campeonato-catarinense-2025': 'catarinense-2025',
  'copa-sul-sudeste-2026': 'sul-sudeste-2026',
} as const;
/** Taças que passam de campeão em campeão com o mesmo desenho: valem da primeira à última edição em que foram vistas nas fotos. */
const FAMOUS = [
  { cup: 'copa-libertadores', model: 'libertadores', from: 1960 },
  { cup: 'campeonato-brasileiro', model: 'brasileirao', from: 2014 },
  { cup: 'campeonato-brasileiro', model: 'bolinhas', from: 1975, to: 1992, except: 1987 }, // em 1987 cada módulo teve a sua
  { cup: 'campeonato-brasileiro-serie-b', model: 'serie-b', from: 2025 },
  { cup: 'copa-do-brasil', model: 'copa-do-brasil', from: 2013 },
  { cup: 'copa-do-nordeste', model: 'nordeste', from: 2016 },
  { cup: 'copa-sul-americana', model: 'sul-americana', from: 2002 },
  { cup: 'recopa-sul-americana', model: 'recopa', from: 2017 },
] as const;
interface Span {
  cup: string;
  from: number;
  to?: number;
  except?: number;
}
export type Replica = (typeof REPLICAS)[keyof typeof REPLICAS] | (typeof FAMOUS)[number]['model'];
export type CupModel = Replica | TrophyLevel;
export interface Win {
  name: string;
  level: TrophyLevel;
  year: number | null;
}
export const CUP_MODELS: CupModel[] = [...Object.values(REPLICAS), ...FAMOUS.map((f) => f.model), 'international', 'national', 'regional', 'state', 'city', 'friendly'];

export function replicaOf({ name, year }: Win): Replica | undefined {
  const cup = slug(name);
  const one = (REPLICAS as Record<string, Replica>)[`${cup}-${year}`];
  if (one || !year) return one;
  return FAMOUS.find((f: Span) => f.cup === cup && year >= f.from && year <= (f.to ?? Infinity) && year !== f.except)?.model;
}
/** Sem foto da taça de verdade, fica a taça clássica da importância da competição. */
export const cupModel = (win: Win): CupModel => replicaOf(win) ?? win.level;
/** Quanto a câmera se afasta, para a taça larga caber inteira. */
export const cupReach = (model: CupModel) => ({ 'catarinense-2012': 1.4, nordeste: 1.12, brasileirao: 1.06, 'copa-do-brasil': 1.04 } as Partial<Record<CupModel, number>>)[model] ?? 1;
