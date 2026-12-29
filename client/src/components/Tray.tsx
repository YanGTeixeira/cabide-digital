import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import styled from 'styled-components';
import type { DealItem } from '@/types';
import * as api from '@/utils/api';
import { formatPrice } from '@/utils/format';
import { useT } from '@/contexts/LocaleContext';
import { CloseIcon, ShirtIcon } from '@/components/icons';

/** As duas bandejas lado a lado, como numa mesa de troca; no celular, uma embaixo da outra. */
export const Table = styled.div`
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  align-items: start;
  gap: 20px;

  @media (max-width: 820px) {
    grid-template-columns: minmax(0, 1fr);
  }
`;
const Box = styled.section`
  display: grid;
  align-content: start;
  gap: 16px;
  min-width: 0;
  min-height: 236px;
  padding: 18px;
  border-top: 5px solid var(--steel);
  border-radius: 0 0 var(--radius-lg) var(--radius-lg);
  background: var(--surface);

  ul {
    display: flex;
    flex-wrap: wrap;
    gap: 14px;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  li {
    position: relative;
    width: 104px;
    font-size: var(--text-sm);
    line-height: 1.35;
    overflow-wrap: anywhere;
  }
  .photo {
    display: grid;
    place-items: center;
    width: 104px;
    height: 130px;
    margin-bottom: 6px;
    overflow: hidden;
    border-radius: var(--radius-photo);
    background: var(--surface-2);
    color: var(--steel);
  }
  img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }
  b {
    display: block;
    font-weight: 650;
  }
  li button {
    position: absolute;
    top: 4px;
    right: 4px;
    display: grid;
    place-items: center;
    width: 32px;
    height: 32px;
    border: 0;
    border-radius: 50%;
    background: rgba(15, 23, 29, 0.72);
    color: #fff;
  }
  .cash {
    font-size: var(--text-xl);
    font-stretch: 112%;
    font-weight: 700;
    color: var(--sale);
  }
  .nothing {
    color: var(--ink-2);
  }
`;

interface TrayProps {
  title: string;
  items: DealItem[];
  cash?: number;
  onRemove?: (id: string) => void;
  children?: ReactNode;
}
export function Tray({ title, items, cash, onRemove, children }: TrayProps) {
  const { t, locale } = useT();
  const picture = (i: DealItem) => <span className="photo">{i.thumb ? <img src={api.mediaUrl(i.thumb)} alt="" loading="lazy" /> : <ShirtIcon size={48} />}</span>;
  return (
    <Box>
      <h2>{title}</h2>
      {items.length > 0 && (
        <ul>
          {items.map((i) => (
            <li key={i.id}>
              {onRemove ? picture(i) : <Link to={`/camisas/${i.id}`}>{picture(i)}</Link>}
              <b>{i.name}</b>
              {[i.team, i.year].filter(Boolean).join(', ')}
              {onRemove && (
                <button type="button" onClick={() => onRemove(i.id)} aria-label={`${t('common.remove')}: ${i.name}`}>
                  <CloseIcon size={16} />
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      {!!cash && <p className="cash">{formatPrice(cash, locale)}</p>}
      {!items.length && !cash && <p className="nothing">{t('deal.emptyTray')}</p>}
      {children}
    </Box>
  );
}
