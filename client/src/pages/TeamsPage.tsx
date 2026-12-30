import { useMemo } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import styled from 'styled-components';
import type { TeamCard } from '@/types';
import * as api from '@/utils/api';
import { slug } from '@/utils/format';
import { useT } from '@/contexts/LocaleContext';
import { useTeams } from '@/hooks/history';
import { useTitle } from '@/hooks/useTitle';
import { EmptyState, ErrorState, Input, Loading, PageHeader } from '@/components/ui';
import { ShieldIcon } from '@/components/icons';

const Search = styled.div`
  max-width: 460px;
  margin-bottom: 32px;

  p {
    margin: 8px 0 0;
    color: var(--ink-2);
    font-size: var(--text-sm);
  }
`;
const Group = styled.section`
  margin-top: 40px;

  h2 {
    margin-bottom: 8px;
    font-size: var(--text-lg);
    font-weight: 800;
  }
  ul {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(min(100%, 300px), 1fr));
    gap: 0 32px;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  a {
    display: grid;
    grid-template-columns: 44px minmax(0, 1fr);
    align-items: center;
    gap: 16px;
    height: 100%;
    padding: 12px 8px;
    border-top: 1px solid var(--line);
  }
  a:hover {
    background: var(--surface-2);
  }
  img,
  svg {
    width: 44px;
    height: 48px;
    object-fit: contain;
    color: var(--steel);
  }
  b {
    display: block;
    overflow-wrap: anywhere;
    font-size: var(--text-md);
    font-weight: 750;
    line-height: 1.2;
  }
  span {
    color: var(--ink-2);
    font-size: var(--text-sm);
  }
`;

/** "Florianópolis, Santa Catarina": o que vem depois da última vírgula. */
const stateOf = (team: TeamCard) => (team.city.includes(',') ? team.city.slice(team.city.lastIndexOf(',') + 1).trim() : '');

export function TeamsPage() {
  const { t } = useT();
  const query = useTeams();
  // na URL: quem abre um time e volta encontra a mesma busca
  const [params, setParams] = useSearchParams();
  const wanted = params.get('q') ?? '';
  useTitle(t('team.all'));
  const found = useMemo(() => {
    const words = slug(wanted).split('-').filter(Boolean);
    return (query.data ?? []).filter((team) => words.every((w) => slug(`${team.name} ${team.city}`).includes(w)));
  }, [query.data, wanted]);
  /** Primeiro os times com camisas, depois por estado; o estado com mais camisas vem antes. */
  const groups = useMemo(() => {
    const map = new Map<string, TeamCard[]>();
    for (const team of found) map.set(stateOf(team), [...(map.get(stateOf(team)) ?? []), team]);
    const shirts = (list: TeamCard[]) => list.reduce((n, team) => n + team.shirts, 0);
    return [...map].sort(([a, x], [b, y]) => Number(!a) - Number(!b) || shirts(y) - shirts(x) || a.localeCompare(b, 'pt-BR'));
  }, [found]);
  if (query.isPending) return <Loading />;
  if (query.isError) return <ErrorState error={query.error} onRetry={query.refetch} />;
  return (
    <>
      <PageHeader>
        <h1>{t('team.all')}</h1>
      </PageHeader>
      {query.data.length ? (
        <>
          <Search role="search">
            <Input type="search" value={wanted} placeholder={t('team.search')} aria-label={t('team.search')} onChange={(e) => setParams(e.target.value ? { q: e.target.value } : {}, { replace: true })} />
            <p aria-live="polite">{found.length ? t('team.found', { n: found.length }) : t('team.noMatch')}</p>
          </Search>
          {groups.map(([state, teams]) => (
            <Group key={state}>
              <h2>{state || t('team.elsewhere')}</h2>
              <ul>
                {teams.map((team) => (
                  <li key={team.slug}>
                    <Link to={`/times/${team.slug}`}>
                      {team.crest ? <img src={api.mediaUrl(team.crest)} alt="" loading="lazy" /> : <ShieldIcon />}
                      <div>
                        <b>{team.name}</b>
                        <span>
                          {[
                            team.city.split(',')[0],
                            team.shirts > 0 && t(team.shirts === 1 ? 'team.shirt' : 'team.shirts', { n: team.shirts }),
                            team.trophies > 0 && t(team.trophies === 1 ? 'team.cup' : 'team.cups', { n: team.trophies }),
                          ]
                            .filter(Boolean)
                            .join(', ')}
                        </span>
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>
            </Group>
          ))}
        </>
      ) : (
        <EmptyState>{t('team.none')}</EmptyState>
      )}
    </>
  );
}
