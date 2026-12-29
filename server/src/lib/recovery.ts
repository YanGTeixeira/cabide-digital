import { createHash, randomInt } from 'node:crypto';

const LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // sem as que se confundem escritas à mão
/** 16 letras sorteadas: longo demais para adivinhar, então um resumo simples já protege o que fica no banco. */
export function newRecovery() {
  const letters = Array.from({ length: 16 }, () => LETTERS[randomInt(LETTERS.length)]).join('');
  return { code: letters.match(/.{4}/g)!.join('-'), hash: recoveryHash(letters) };
}
/** Aceita com ou sem traços, em maiúsculas ou minúsculas. */
export const recoveryHash = (code: string) => createHash('sha256').update(code.toUpperCase().replace(/[^A-Z0-9]/g, '')).digest('hex');
