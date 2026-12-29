import { slug } from '@/utils/format';

export type StadiumModel = 'adolfo-konder' | 'ressacada';
interface Known {
  model: StadiumModel;
  /** O ano que a página mostra primeiro: aquele de que há mais fotos. */
  show: number;
  /** Desde quando há refletores para acender. */
  lights: number;
}
/** Estádios modelados a partir de fotos. A construção muda com o ano (`client/src/three/stadium.ts`). */
const MODELS: Record<string, Known> = {
  'adolfo-konder': { model: 'adolfo-konder', show: 1980, lights: 1951 },
  ressacada: { model: 'ressacada', show: 2100, lights: 1986 },
};
export const stadiumOf = (name: string): Known | undefined => MODELS[slug(name).replace(/^estadio-(da-|do-)?/, '')];
