import { Link } from 'react-router-dom';
import styled from 'styled-components';
import type { WishMatch } from '@/types';
import * as api from '@/utils/api';
import { useT } from '@/contexts/LocaleContext';
import { ShirtIcon } from '@/components/icons';

const Box = styled.div`
  margin-top: 12px;
  padding: 10px;
  border-radius: var(--radius);
  background: var(--surface-2);
  font-size: var(--text-sm);

  strong {
    display: block;
    margin-bottom: 6px;
  }
  a {
    display: flex;
    align-items: center;
    gap: 8px;
    min-height: 44px;
    line-height: 1.3;
    overflow-wrap: anywhere;
  }
  a:hover span {
    text-decoration: underline;
  }
  img {
    flex: none;
    width: 32px;
    height: 40px;
    border-radius: 3px;
    object-fit: cover;
  }
  em {
    display: block;
    color: var(--accent-text);
    font-style: normal;
    font-weight: 650;
  }
  small {
    display: block;
    color: var(--ink-2);
    font-size: inherit;
  }
`;

/** Quem já tem a camisa procurada. */
export function WishOwners({ match }: { match?: WishMatch }) {
  const { t } = useT();
  if (!match?.total) return null;
  return (
    <Box>
      <strong>{t('wishes.whoHas')}</strong>
      {match.shirts.map((s) => (
        <Link key={s.id} to={`/camisas/${s.id}`}>
          {s.thumb ? <img src={api.mediaUrl(s.thumb)} alt="" loading="lazy" /> : <ShirtIcon size={24} />}
          <span>
            {s.owner.name}
            <small>{s.name}</small>
            {s.status !== 'colecao' && <em>{t(`status.${s.status}`)}</em>}
          </span>
        </Link>
      ))}
      {match.total > match.shirts.length && <small>{t('wishes.moreOwners', { count: match.total - match.shirts.length })}</small>}
    </Box>
  );
}
