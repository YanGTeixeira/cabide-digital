import { z } from 'zod';

export const text = (max: number) => z.string().trim().max(max, `Use no máximo ${max} caracteres.`);

/** "Guga Kuerten" e "guga  kuerten" viram "guga-kuerten": serve de endereço e pra juntar grafias. */
export const slug = (value: string) =>
  value
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-+|-+$/g, '');

/** Data que pode ser só o ano ou só mês e ano: muita peça antiga não tem o dia. */
export const partialDate = z.string().refine((v) => {
  const [, y, m, d] = /^(\d{4})(?:-(\d{2})(?:-(\d{2}))?)?$/.exec(v) ?? [];
  if (!y || +y < 1860 || +y > 2100) return false;
  const date = new Date(Date.UTC(+y, m ? +m - 1 : 0, d ? +d : 1));
  return (!m || date.getUTCMonth() === +m - 1) && (!d || date.getUTCDate() === +d);
}, 'Data inválida. Use dd/mm/aaaa, mm/aaaa ou só o ano.');
export const optionalDate = z.union([z.literal(''), partialDate], 'Data inválida. Use dd/mm/aaaa, mm/aaaa ou só o ano.');
