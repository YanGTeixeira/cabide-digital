import { Link, useNavigate, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import styled from 'styled-components';
import * as api from '@/utils/api';
import { useT } from '@/contexts/LocaleContext';
import { useTitle } from '@/hooks/useTitle';
import { ErrorState, Loading } from '@/components/ui';
import { PostCard } from '@/components/FeedCard';
import { ArrowLeftIcon } from '@/components/icons';

const Column = styled.div`
  max-width: 600px;
  margin: 0 auto;

  > a {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    min-height: 42px;
    margin-bottom: 8px;
    color: var(--ink-2);
    font-weight: 600;
  }
`;

export function PostPage() {
  const id = useParams().id!;
  const { t } = useT();
  const navigate = useNavigate();
  const query = useQuery({ queryKey: ['post', id], queryFn: () => api.fetchPost(id), select: (d) => d.post });
  useTitle(t('post.title'));
  return (
    <Column>
      <h1 className="sr-only">{t('post.title')}</h1>
      <Link to="/comunidade">
        <ArrowLeftIcon size={18} />
        {t('nav.feed')}
      </Link>
      {query.isPending && <Loading />}
      {query.isError && <ErrorState error={query.error} onRetry={query.refetch} />}
      {query.data && <PostCard post={query.data} open onDeleted={() => navigate('/comunidade', { replace: true })} />}
    </Column>
  );
}
