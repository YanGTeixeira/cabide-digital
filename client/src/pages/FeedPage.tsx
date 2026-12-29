import { useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useInfiniteQuery } from '@tanstack/react-query';
import styled from 'styled-components';
import type { FeedFilter } from '@/types';
import * as api from '@/utils/api';
import { useAuth } from '@/contexts/AuthContext';
import { useT } from '@/contexts/LocaleContext';
import { useViewAs } from '@/contexts/ViewAsContext';
import { useEndless } from '@/hooks/useEndless';
import { Button, EmptyState, ErrorState, FilterBar, FilterButton, Loading } from '@/components/ui';
import { Collectors } from '@/components/Collectors';
import { Composer } from '@/components/Composer';
import { FeedCard, groupFeed } from '@/components/FeedCard';

const Page = styled.div`
  display: grid;
  grid-template-columns: minmax(0, 600px) 280px;
  grid-template-rows: auto 1fr;
  justify-content: center;
  gap: 24px 40px;

  > header {
    display: grid;
    gap: 14px;
  }
  > aside {
    grid-area: 1 / 2 / 3 / 3;
  }
  /* sem ninguém para sugerir, a coluna volta para o centro */
  &:has(> aside:empty) {
    grid-template-columns: minmax(0, 600px);
  }
  > aside:empty {
    display: none;
  }
  @media (max-width: 980px) {
    grid-template-columns: minmax(0, 600px);
    grid-template-rows: none;
    > aside {
      grid-area: auto;
      min-width: 0;
    }
  }
`;
const Stream = styled.div`
  display: grid;
  gap: 20px;
  align-content: start;
  min-width: 0;
`;
const End = styled.div`
  padding: 16px;
  color: var(--ink-2);
  text-align: center;
`;

const FILTERS = [
  ['all', 'feed.filter.all'],
  ['friends', 'feed.filter.friends'],
  ['venda', 'status.venda'],
  ['troca', 'status.troca'],
  ['wishes', 'feed.filter.wishes'],
] as const;

export function FeedPage() {
  const { t } = useT();
  const { viewAs } = useViewAs();
  const { user } = useAuth();
  const [params, setParams] = useSearchParams();
  const filter: FeedFilter = FILTERS.find(([f]) => f === params.get('filtro'))?.[0] ?? 'all';
  const query = useInfiniteQuery({
    queryKey: ['feed', filter],
    queryFn: ({ pageParam }) => api.fetchFeed(filter, pageParam),
    initialPageParam: null as string | null,
    getNextPageParam: (page) => page.nextCursor,
  });
  const items = useMemo(() => groupFeed(query.data?.pages.flatMap((p) => p.posts) ?? []), [query.data]);
  const sentinel = useEndless(query);
  const { hasNextPage, isFetchingNextPage, isFetchNextPageError, fetchNextPage } = query;

  return (
    <Page>
      <header>
        <h1>{t('nav.feed')}</h1>
        {user && !viewAs && <Composer />}
        {!user && <p>{t('guest.welcome')}</p>}
      </header>
      <aside>
        <Collectors />
      </aside>
      <Stream>
        <FilterBar>
          {FILTERS.filter(([value]) => user || value !== 'friends').map(([value, key]) => (
            <FilterButton key={value} aria-pressed={filter === value} onClick={() => setParams(value === 'all' ? {} : { filtro: value }, { replace: true })}>
              {t(key)}
            </FilterButton>
          ))}
        </FilterBar>
        {query.isPending && <Loading />}
        {query.isError && !items.length && <ErrorState error={query.error} onRetry={query.refetch} />}
        {items.map((item) => (
          <FeedCard key={item.kind === 'album' ? item.items[0].id : item.id} item={item} />
        ))}
        <div ref={sentinel} />
        {isFetchNextPageError && (
          <End>
            <Button onClick={() => fetchNextPage()}>{t('common.retry')}</Button>
          </End>
        )}
        {isFetchingNextPage && <End role="status">{t('common.loading')}</End>}
        {query.isSuccess && !items.length && !hasNextPage && <EmptyState>{t('feed.empty')}</EmptyState>}
        {query.isSuccess && !hasNextPage && items.length > 0 && <End>{t('feed.end')}</End>}
      </Stream>
    </Page>
  );
}
