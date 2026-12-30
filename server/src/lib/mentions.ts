/** Um time citado num texto: o trecho como está escrito e o endereço da página dele. */
export interface Mention {
  text: string;
  slug: string;
}
const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const cited = (text: string, mention: string) => new RegExp(`(?<![\\p{L}\\p{N}])${escape(mention)}(?![\\p{L}\\p{N}])`, 'u').test(text);

/**
 * Os times que um texto novo cita, pelo que a página já sabe: se "Caxias" já leva ao de Joinville nesta história, continua levando.
 * Trecho que leva a dois times fica de fora, porque daqui não dá para saber qual é.
 */
export function mentionsIn(text: string, known: Mention[]): Mention[] {
  const bySpelling = new Map<string, string | null>();
  for (const m of known) bySpelling.set(m.text, bySpelling.has(m.text) && bySpelling.get(m.text) !== m.slug ? null : m.slug);
  return [...bySpelling].flatMap(([spelling, slug]) => (slug && cited(text, spelling) ? [{ text: spelling, slug }] : []));
}
