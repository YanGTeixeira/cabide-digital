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
export type Replica = (typeof REPLICAS)[keyof typeof REPLICAS];
export type CupModel = Replica | TrophyLevel;
export interface Win {
  name: string;
  level: TrophyLevel;
  year: number | null;
}
export const CUP_MODELS: CupModel[] = [...Object.values(REPLICAS), 'national', 'regional', 'state', 'city', 'friendly'];

export const replicaOf = (win: Win): Replica | undefined => (REPLICAS as Record<string, Replica>)[`${slug(win.name)}-${win.year}`];
/** Sem foto da taça de verdade, fica a taça clássica da importância da competição. */
export const cupModel = (win: Win): CupModel => replicaOf(win) ?? win.level;
