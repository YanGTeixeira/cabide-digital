import type { ReactNode } from 'react';
import styled from 'styled-components';
import type { Wish } from '@/types';
import * as api from '@/utils/api';
import { formatPrice } from '@/utils/format';
import { useT } from '@/contexts/LocaleContext';
import { ShirtIcon } from '@/components/icons';

/** O lugar guardado da camisa: gancho no trilho e contorno tracejado no lugar da peça. */
const Box = styled.div`
  .hook {
    display: block;
    margin: 0 auto -1px;
    color: var(--steel);
  }
  .place {
    display: grid;
    place-items: center;
    aspect-ratio: 4 / 5;
    overflow: hidden;
    border: 2px dashed var(--steel);
    border-radius: var(--radius-photo);
    color: var(--steel);
  }
  .place svg {
    width: 58%;
    height: auto;
    stroke-width: 0.6;
    stroke-dasharray: 1.6 1.4;
  }
  .place img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }
  b {
    display: block;
    margin-top: 12px;
    overflow-wrap: anywhere;
    font-weight: 700;
    line-height: 1.3;
  }
  p {
    margin: 4px 0 0;
    color: var(--ink-2);
    font-size: var(--text-sm);
    line-height: 1.5;
    overflow-wrap: anywhere;
    white-space: pre-line;
  }
  .must {
    color: var(--accent-text);
    font-weight: 700;
  }
`;

export function WishTile({ wish, children }: { wish: Wish; children?: ReactNode }) {
  const { t, wishName, locale } = useWishName();
  const facts = [wish.team, wish.size && t('wishes.sizeValue', { size: wish.size })].filter(Boolean).join(', ');
  return (
    <Box>
      <svg className="hook" width="34" height="34" viewBox="0 0 34 34" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden>
        <path d="M12 10a5 5 0 1 1 7.500 4.300c-1.700 1-2.500 1.900-2.500 3.700v3M17 21 5 33M17 21l12 12" />
      </svg>
      <div className="place">{wish.thumb ? <img src={api.mediaUrl(wish.thumb)} alt="" loading="lazy" /> : <ShirtIcon size={120} />}</div>
      <b>{wishName(wish)}</b>
      <p>{facts}</p>
      <p className={wish.priority === 3 ? 'must' : undefined}>{t(`wishes.priority.${wish.priority}`)}</p>
      {wish.note && <p>{wish.note}</p>}
      {wish.maxPrice != null && <p>{t('wishes.upTo', { price: formatPrice(wish.maxPrice, locale) })}</p>}
      {children}
    </Box>
  );
}

/** "Primeira camisa 1992": o desejo não tem nome próprio. */
export function useWishName() {
  const { t, locale } = useT();
  const wishName = ({ type, year }: Pick<Wish, 'type' | 'year'>) => [type === 'Outros' ? t('wishes.anyType') : t(`type.${type}` as 'type.Outros'), year].filter(Boolean).join(' ');
  /** A conversa com quem procura, com a mensagem já escrita. */
  const reply = (owner: string, w: Pick<Wish, 'team' | 'type' | 'year'>) => {
    const name = [w.team, w.type !== 'Outros' && t(`type.${w.type}` as 'type.Outros').toLocaleLowerCase(), w.year].filter(Boolean).join(' ');
    return `/mensagens/${owner}?texto=${encodeURIComponent(t('wishes.haveText', { name }))}`;
  };
  return { t, locale, wishName, reply };
}
