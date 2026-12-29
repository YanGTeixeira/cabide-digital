import { useEffect, useRef } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useInfiniteQuery } from '@tanstack/react-query';
import styled from 'styled-components';
import type { FeedFilter, FeedPost } from '@/types';
import * as api from '@/utils/api';
import { formatPrice, timeAgo } from '@/utils/format';
import { useT } from '@/contexts/LocaleContext';
import { Avatar, Button, EmptyState, ErrorState, FilterBar, FilterButton, Loading } from '@/components/ui';
import { ActionButton, LikeButton } from '@/components/LikeButton';
import { CommentIcon } from '@/components/icons';

const Column = styled.div`
  max-width: 600px;
  margin: 0 auto;

  h1 {
    margin-bottom: 14px;
  }
`;
const Post = styled.article`
  margin-top: 24px;
  overflow: hidden;
  border-radius: var(--radius-lg);
  background: var(--surface);
`;
const Head = styled(Link)`
  display: flex;
  align-items: center;
  gap: 11px;
  padding: 13px 16px;
  font-weight: 650;

  time {
    display: block;
    color: var(--ink-2);
    font-size: var(--text-sm);
    font-weight: 400;
  }
`;
const Photo = styled.div`
  aspect-ratio: 1;
  background: var(--surface-2);

  img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }
`;
const Body = styled.div`
  display: block;
  padding: 16px 16px 4px;

  > p {
    margin-top: 6px;
    overflow-wrap: anywhere;
    white-space: pre-line;
  }
  /* o texto inteiro fica na página da camisa */
  .story {
    display: -webkit-box;
    overflow: hidden;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 4;
  }
  .meta {
    margin-top: 2px;
    color: var(--ink-2);
  }
`;
const Offer = styled.p<{ $status: 'venda' | 'troca' }>`
  color: var(${({ $status }) => ($status === 'venda' ? '--sale' : '--trade')});
  font-weight: 700;
`;
const Actions = styled.div`
  display: flex;
  gap: 4px;
  padding: 4px 6px 8px;
`;
const End = styled.div`
  padding: 32px;
  color: var(--ink-2);
  text-align: center;
`;

function PostCard({ post }: { post: FeedPost }) {
  const { t, locale } = useT();
  const url = `/camisas/${post.id}`;
  return (
    <Post>
      <Head to={post.isMine ? '/perfil' : `/pessoas/${post.owner.id}`}>
        <Avatar person={post.owner} />
        <span>
          {post.owner.name}
          {post.isMine && ` (${t('common.you')})`}
          <time dateTime={new Date(post.createdAt).toISOString()}>{timeAgo(post.createdAt, locale)}</time>
        </span>
      </Head>
      <Link to={url}>
        <Photo style={post.color ? { background: post.color } : undefined}>
          {post.image && <img src={api.mediaUrl(post.image)} alt={post.name} loading="lazy" decoding="async" />}
        </Photo>
        <Body>
          <h2>{post.name}</h2>
          <div className="meta">{[post.team, post.year].filter(Boolean).join(', ')}</div>
          {post.status !== 'colecao' && (
            <Offer $status={post.status}>
              {t(`status.${post.status}`)}
              {post.status === 'venda' && post.price != null && `: ${formatPrice(post.price, locale)}`}
            </Offer>
          )}
          {post.details && <p className="story">{post.details}</p>}
        </Body>
      </Link>
      <Actions>
        <LikeButton shirt={post} />
        <ActionButton as={Link} {...{ to: url }} aria-label={`${t('comments.title')}: ${post.commentCount}`}>
          <CommentIcon size={20} />
          {post.commentCount}
        </ActionButton>
      </Actions>
    </Post>
  );
}

const FILTERS = [
  ['all', 'feed.filter.all'],
  ['friends', 'feed.filter.friends'],
  ['venda', 'status.venda'],
  ['troca', 'status.troca'],
] as const;

export function FeedPage() {
  const { t } = useT();
  const [params, setParams] = useSearchParams();
  const filter: FeedFilter = FILTERS.find(([f]) => f === params.get('filtro'))?.[0] ?? 'all';
  const query = useInfiniteQuery({
    queryKey: ['feed', filter],
    queryFn: ({ pageParam }) => api.fetchFeed(filter, pageParam),
    initialPageParam: null as string | null,
    getNextPageParam: (page) => page.nextCursor,
  });
  const posts = query.data?.pages.flatMap((p) => p.posts) ?? [];

  const { hasNextPage, isFetchingNextPage, isFetchNextPageError, fetchNextPage } = query;
  const sentinel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!sentinel.current || !hasNextPage || isFetchingNextPage || isFetchNextPageError) return;
    const observer = new IntersectionObserver(([entry]) => entry.isIntersecting && fetchNextPage(), { rootMargin: '800px' });
    observer.observe(sentinel.current);
    return () => observer.disconnect();
  }, [hasNextPage, isFetchingNextPage, isFetchNextPageError, fetchNextPage]);

  return (
    <Column>
      <h1>{t('nav.feed')}</h1>
      <FilterBar>
        {FILTERS.map(([value, key]) => (
          <FilterButton key={value} aria-pressed={filter === value} onClick={() => setParams(value === 'all' ? {} : { filtro: value }, { replace: true })}>
            {t(key)}
          </FilterButton>
        ))}
      </FilterBar>
      {query.isPending && <Loading />}
      {query.isError && !posts.length && <ErrorState error={query.error} onRetry={query.refetch} />}
      {posts.map((post) => (
        <PostCard key={post.id} post={post} />
      ))}
      <div ref={sentinel} />
      {isFetchNextPageError && (
        <End>
          <Button onClick={() => fetchNextPage()}>{t('common.retry')}</Button>
        </End>
      )}
      {isFetchingNextPage && <End role="status">{t('common.loading')}</End>}
      {query.isSuccess && !posts.length && <EmptyState>{t('feed.empty')}</EmptyState>}
      {query.isSuccess && !hasNextPage && posts.length > 0 && <End>{t('feed.end')}</End>}
    </Column>
  );
}
