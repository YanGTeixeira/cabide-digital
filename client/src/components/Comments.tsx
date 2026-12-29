import { useState, type FormEvent } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import styled from 'styled-components';
import * as api from '@/utils/api';
import { timeAgo } from '@/utils/format';
import { useFeedback } from '@/contexts/FeedbackContext';
import { useAuth } from '@/contexts/AuthContext';
import { useT } from '@/contexts/LocaleContext';
import { Avatar, Button, ButtonLink, ErrorState, IconButton, Input } from '@/components/ui';
import { ReportButton } from '@/components/ReportButton';
import { TrashIcon } from '@/components/icons';

const List = styled.ul`
  display: grid;
  gap: 16px;
  margin: 16px 0;
  padding: 0;
  list-style: none;

  li {
    display: grid;
    grid-template-columns: auto 1fr auto;
    gap: 10px;
  }
  p {
    overflow-wrap: anywhere;
  }
  .tools {
    display: flex;
    color: var(--ink-2);
  }
  a {
    font-weight: 650;
  }
  time {
    margin-left: 8px;
    color: var(--ink-3);
    font-size: var(--text-sm);
  }
`;
const Form = styled.form`
  display: grid;
  grid-template-columns: 1fr auto;
  gap: 8px;
`;
const Empty = styled.p`
  margin: 12px 0 16px;
  color: var(--ink-2);
`;

export const useComments = (on: api.Target, id: string, enabled = true) =>
  useQuery({ queryKey: ['comments', id], queryFn: () => api.fetchComments(on, id), select: (d) => d.comments, enabled });

/** `quiet`: dentro de um cartão do feed, sem título nem o convite para comentar. */
export function Comments({ on = 'shirts', id, quiet }: { on?: api.Target; id: string; quiet?: boolean }) {
  const { t, locale } = useT();
  const { confirm, notifyError } = useFeedback();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const { pathname, search } = useLocation();
  const [text, setText] = useState('');
  const query = useComments(on, id);

  const refresh = () => {
    for (const key of ['feed', 'posts']) queryClient.invalidateQueries({ queryKey: [key], refetchType: 'none' });
    return queryClient.invalidateQueries({ queryKey: ['comments', id] });
  };
  const send = useMutation({
    mutationFn: (value: string) => api.postComment(on, id, value),
    onSuccess: () => {
      setText('');
      return refresh();
    },
    onError: notifyError,
  });
  const remove = useMutation({ mutationFn: (comment: string) => api.deleteComment(on, id, comment), onSuccess: refresh, onError: notifyError });

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (text.trim() && !send.isPending) send.mutate(text.trim());
  }
  async function handleRemove(comment: string) {
    if (await confirm({ message: t('comments.confirmDelete'), confirmLabel: t('common.delete') })) remove.mutate(comment);
  }

  return (
    <section>
      <h2 className={quiet ? 'sr-only' : undefined}>{t('comments.title')}</h2>
      {query.isError && <ErrorState error={query.error} onRetry={query.refetch} />}
      {!quiet && query.data?.length === 0 && <Empty>{t('comments.empty')}</Empty>}
      {!!query.data?.length && (
        <List>
          {query.data.map((c) => (
            <li key={c.id}>
              <Avatar person={c.author} size={34} />
              <div>
                {c.author.id ? <Link to={`/pessoas/${c.author.id}`}>{c.author.name}</Link> : c.author.name}
                <time dateTime={new Date(c.createdAt).toISOString()}>{timeAgo(c.createdAt, locale)}</time>
                <p>{c.text}</p>
              </div>
              <span className="tools">
                {c.author.id && c.author.id !== user?.id && <ReportButton icon kind="comment" target={c.id} />}
                {c.canDelete && (
                  <IconButton onClick={() => handleRemove(c.id)} aria-label={t('common.delete')}>
                    <TrashIcon size={17} />
                  </IconButton>
                )}
              </span>
            </li>
          ))}
        </List>
      )}
      {!user && quiet && (
        <ButtonLink to="/entrar" state={{ from: pathname + search }}>
          {t('guest.comment')}
        </ButtonLink>
      )}
      {user && <Form onSubmit={handleSubmit}>
        <Input
          value={text}
          onChange={(e) => setText(e.target.value)}
          maxLength={500}
          placeholder={t('comments.placeholder')}
          aria-label={t('comments.placeholder')}
        />
        <Button disabled={!text.trim() || send.isPending}>{t('comments.send')}</Button>
      </Form>}
    </section>
  );
}
