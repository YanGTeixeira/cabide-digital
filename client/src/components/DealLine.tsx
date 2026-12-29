import { Link } from 'react-router-dom';
import styled from 'styled-components';
import type { DealCard } from '@/types';
import * as api from '@/utils/api';
import { formatPrice, timeAgo } from '@/utils/format';
import { useT } from '@/contexts/LocaleContext';

const Line = styled(Link)`
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  align-items: center;
  gap: 4px 14px;
  padding: 14px 16px;
  background: var(--surface);

  &:hover {
    background: var(--surface-2);
  }
  .photos {
    display: flex;
  }
  img {
    width: 40px;
    height: 50px;
    border: 2px solid var(--surface);
    border-radius: 4px;
    object-fit: cover;
  }
  img + img {
    margin-left: -18px;
  }
  strong {
    display: block;
  }
  p {
    overflow-wrap: anywhere;
    color: var(--ink-2);
    font-size: var(--text-sm);
  }
  .state {
    font-size: var(--text-sm);
    font-weight: 650;
    text-align: right;
  }
  .state.wait {
    color: var(--accent-text);
  }
  time {
    display: block;
    color: var(--ink-2);
    font-weight: 400;
  }
  @media (max-width: 560px) {
    grid-template-columns: auto minmax(0, 1fr);
    .state {
      grid-column: 2;
      text-align: left;
    }
    time {
      display: inline;
      margin-left: 8px;
    }
  }
`;

export function DealLine({ deal, showName = true }: { deal: DealCard; showName?: boolean }) {
  const { t, locale } = useT();
  const { give, get, cash, cashFrom } = deal.offer;
  const side = (items: DealCard['offer']['give'], paid: boolean) => [...items.map((i) => i.name), paid && formatPrice(cash, locale)].filter(Boolean).join(' + ');
  return (
    <Line to={`/negociacoes/${deal.id}`}>
      <span className="photos">{[...get, ...give].slice(0, 3).map((i) => i.thumb && <img key={i.id} src={api.mediaUrl(i.thumb)} alt="" loading="lazy" />)}</span>
      <span>
        {showName && <strong>{deal.with.name}</strong>}
        <p>{t('deal.summary', { give: side(give, cashFrom === 'me'), get: side(get, cashFrom === 'them') })}</p>
      </span>
      <span className={deal.waiting ? 'state wait' : 'state'}>
        {deal.waiting ? t('deal.yourTurn') : t(`deal.status.${deal.status}`)}
        <time dateTime={new Date(deal.updatedAt).toISOString()}>{timeAgo(deal.updatedAt, locale)}</time>
      </span>
    </Line>
  );
}
export const DealList = styled.div`
  display: grid;
  gap: 1px;
  overflow: hidden;
  border-radius: var(--radius-lg);
`;
