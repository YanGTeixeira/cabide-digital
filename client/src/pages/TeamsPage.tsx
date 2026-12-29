import { Link } from 'react-router-dom';
import styled from 'styled-components';
import * as api from '@/utils/api';
import { useT } from '@/contexts/LocaleContext';
import { useTeams } from '@/hooks/history';
import { useTitle } from '@/hooks/useTitle';
import { EmptyState, ErrorState, Loading, PageHeader } from '@/components/ui';
import { ShieldIcon } from '@/components/icons';

const List = styled.ul`
  margin: 0;
  padding: 0;
  list-style: none;

  a {
    display: grid;
    grid-template-columns: 56px minmax(0, 1fr);
    align-items: center;
    gap: 18px;
    padding: 14px 8px;
    border-top: 1px solid var(--line);
  }
  a:hover {
    background: var(--surface-2);
  }
  img,
  svg {
    width: 56px;
    height: 60px;
    object-fit: contain;
    color: var(--steel);
  }
  b {
    display: block;
    overflow-wrap: anywhere;
    font-size: var(--text-xl);
    font-weight: 750;
    line-height: 1.2;
  }
  span {
    color: var(--ink-2);
  }
`;

export function TeamsPage() {
  const { t } = useT();
  const query = useTeams();
  useTitle(t('team.all'));
  if (query.isPending) return <Loading />;
  if (query.isError) return <ErrorState error={query.error} onRetry={query.refetch} />;
  return (
    <>
      <PageHeader>
        <h1>{t('team.all')}</h1>
      </PageHeader>
      {query.data.length ? (
        <List>
          {query.data.map((team) => (
            <li key={team.slug}>
              <Link to={`/times/${team.slug}`}>
                {team.crest ? <img src={api.mediaUrl(team.crest)} alt="" /> : <ShieldIcon />}
                <div>
                  <b>{team.name}</b>
                  <span>{[t(team.shirts === 1 ? 'team.shirt' : 'team.shirts', { n: team.shirts }), team.trophies > 0 && t(team.trophies === 1 ? 'team.cup' : 'team.cups', { n: team.trophies })].filter(Boolean).join(', ')}</span>
                </div>
              </Link>
            </li>
          ))}
        </List>
      ) : (
        <EmptyState>{t('team.none')}</EmptyState>
      )}
    </>
  );
}
