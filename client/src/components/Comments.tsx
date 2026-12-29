import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import styled from 'styled-components';
import * as api from '@/utils/api';
import { timeAgo } from '@/utils/format';
import { useFeedback } from '@/contexts/FeedbackContext';
import { useT } from '@/contexts/LocaleContext';
import { Avatar, Button, ErrorState, IconButton, Input } from '@/components/ui';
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

export function Comments({ shirtId }: { shirtId: string }) {
  const { t, locale } = useT();
  const { confirm, notifyError } = useFeedback();
  const queryClient = useQueryClient();
  const [text, setText] = useState('');
  const query = useQuery({ queryKey: ['comments', shirtId], queryFn: () => api.fetchComments(shirtId), select: (d) => d.comments });

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ['feed'], refetchType: 'none' });
    return queryClient.invalidateQueries({ queryKey: ['comments', shirtId] });
  };
  const send = useMutation({
    mutationFn: (value: string) => api.postComment(shirtId, value),
    onSuccess: () => {
      setText('');
      return refresh();
    },
    onError: notifyError,
  });
  const remove = useMutation({ mutationFn: (id: string) => api.deleteComment(shirtId, id), onSuccess: refresh, onError: notifyError });

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (text.trim() && !send.isPending) send.mutate(text.trim());
  }
  async function handleRemove(id: string) {
    if (await confirm({ message: t('comments.confirmDelete'), confirmLabel: t('common.delete') })) remove.mutate(id);
  }

  return (
    <section>
      <h2>{t('comments.title')}</h2>
      {query.isError && <ErrorState error={query.error} onRetry={query.refetch} />}
      {query.data?.length === 0 && <Empty>{t('comments.empty')}</Empty>}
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
              {c.canDelete && (
                <IconButton onClick={() => handleRemove(c.id)} aria-label={t('common.delete')}>
                  <TrashIcon size={17} />
                </IconButton>
              )}
            </li>
          ))}
        </List>
      )}
      <Form onSubmit={handleSubmit}>
        <Input
          value={text}
          onChange={(e) => setText(e.target.value)}
          maxLength={500}
          placeholder={t('comments.placeholder')}
          aria-label={t('comments.placeholder')}
        />
        <Button disabled={!text.trim() || send.isPending}>{t('comments.send')}</Button>
      </Form>
    </section>
  );
}
