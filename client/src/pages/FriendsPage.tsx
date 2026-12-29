import { useDeferredValue, useState } from 'react';
import { Link } from 'react-router-dom';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import styled from 'styled-components';
import type { Person, Relationship } from '@/types';
import * as api from '@/utils/api';
import { useT } from '@/contexts/LocaleContext';
import { Avatar, EmptyState, ErrorState, Input, Loading } from '@/components/ui';
import { Collectors } from '@/components/Collectors';
import { BlockButton } from '@/components/BlockButton';
import { FriendActions } from '@/components/FriendActions';

const Column = styled.div`
  display: grid;
  gap: 28px;
  max-width: 640px;
  margin: 0 auto;
`;
const List = styled.ul`
  margin: 10px 0 0;
  padding: 0 16px;
  list-style: none;
  border-radius: var(--radius-lg);
  background: var(--surface);

  li {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 10px;
    padding: 12px 0;
  }
  li + li {
    border-top: 1px solid var(--line);
  }
  a {
    display: flex;
    align-items: center;
    gap: 12px;
    margin-right: auto;
    font-weight: 650;
  }
`;

function People({ title, people, relationship }: { title?: string; people: Person[]; relationship: (id: string) => Relationship }) {
  if (!people.length) return null;
  return (
    <section>
      {title && <h2>{title}</h2>}
      <List>
        {people.map((p) => (
          <li key={p.id}>
            <Link to={`/pessoas/${p.id}`}>
              <Avatar person={p} />
              {p.name}
            </Link>
            <FriendActions person={p} relationship={relationship(p.id)} />
          </li>
        ))}
      </List>
    </section>
  );
}

export function FriendsPage() {
  const { t } = useT();
  const [search, setSearch] = useState('');
  const term = useDeferredValue(search.trim());
  const friends = useQuery({ queryKey: ['friends'], queryFn: api.fetchFriends });
  const blocked = useQuery({ queryKey: ['blocked'], queryFn: api.fetchBlocked }).data?.people ?? [];
  const results = useQuery({
    queryKey: ['search', term],
    queryFn: () => api.searchUsers(term),
    enabled: term.length >= 2,
    placeholderData: keepPreviousData,
  });

  if (friends.isPending) return <Loading />;
  if (friends.isError) return <ErrorState error={friends.error} onRetry={friends.refetch} />;

  const { friends: accepted, incoming, outgoing } = friends.data;
  const has = (list: Person[], id: string) => list.some((p) => p.id === id);
  const relationship = (id: string): Relationship =>
    has(accepted, id) ? 'friends' : has(incoming, id) ? 'incoming' : has(outgoing, id) ? 'outgoing' : 'none';
  const isEmpty = !accepted.length && !incoming.length && !outgoing.length;

  return (
    <Column>
      <h1>{t('nav.friends')}</h1>
      <div>
        <Input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder={t('friends.search')} aria-label={t('friends.search')} />
        {term.length >= 2 && results.data && (
          <>
            <People people={results.data.users} relationship={relationship} />
            {!results.data.users.length && <EmptyState>{t('friends.noResults')}</EmptyState>}
          </>
        )}
      </div>
      <People title={t('friends.incoming')} people={incoming} relationship={relationship} />
      <People title={t('nav.friends')} people={accepted} relationship={relationship} />
      <People title={t('friends.outgoing')} people={outgoing} relationship={relationship} />
      {isEmpty && term.length < 2 && <EmptyState>{t('friends.empty')}</EmptyState>}
      <Collectors />
      {blocked.length > 0 && (
        <section>
          <h2>{t('block.many')}</h2>
          <List>
            {blocked.map((p) => (
              <li key={p.id}>
                <Link to={`/pessoas/${p.id}`}>
                  <Avatar person={p} />
                  {p.name}
                </Link>
                <BlockButton person={p} blocked />
              </li>
            ))}
          </List>
        </section>
      )}
    </Column>
  );
}
