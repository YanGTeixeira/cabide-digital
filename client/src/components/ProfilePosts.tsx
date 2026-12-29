import { useInfiniteQuery } from '@tanstack/react-query';
import styled from 'styled-components';
import * as api from '@/utils/api';
import { useT } from '@/contexts/LocaleContext';
import { Button, EmptyState, ErrorState, Loading } from '@/components/ui';
import { Composer } from '@/components/Composer';
import { PostCard } from '@/components/FeedCard';

const Column = styled.section`
  display: grid;
  gap: 20px;
  max-width: 600px;
`;

export function ProfilePosts({ owner, own }: { owner: string; own: boolean }) {
  const { t } = useT();
  const query = useInfiniteQuery({
    queryKey: ['posts', owner],
    queryFn: ({ pageParam }) => api.fetchUserPosts(owner, pageParam),
    initialPageParam: null as string | null,
    getNextPageParam: (page) => page.nextCursor,
  });
  const posts = query.data?.pages.flatMap((p) => p.posts) ?? [];
  return (
    <Column aria-label={t('post.many')}>
      {own && <Composer />}
      {query.isPending && <Loading />}
      {query.isError && !posts.length && <ErrorState error={query.error} onRetry={query.refetch} />}
      {query.isSuccess && !posts.length && <EmptyState>{t('post.none')}</EmptyState>}
      {posts.map((p) => (
        <PostCard key={p.id} post={p} />
      ))}
      {query.hasNextPage && (
        <Button onClick={() => query.fetchNextPage()} disabled={query.isFetchingNextPage}>
          {t('common.loadMore')}
        </Button>
      )}
    </Column>
  );
}
