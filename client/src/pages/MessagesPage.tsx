import { useEffect, useState, type FormEvent } from 'react';
import { Link, NavLink, useParams, useSearchParams } from 'react-router-dom';
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import styled from 'styled-components';
import * as api from '@/utils/api';
import { formatDateTime } from '@/utils/format';
import { useFeedback } from '@/contexts/FeedbackContext';
import { useT } from '@/contexts/LocaleContext';
import { Avatar, Button, ButtonLink, EmptyState, ErrorState, IconButton, Input, Loading } from '@/components/ui';
import { DealLine } from '@/components/DealLine';
import { TalkTabs } from '@/components/TalkTabs';
import { useDeals } from '@/hooks/deals';
import { ArrowLeftIcon, SendIcon } from '@/components/icons';

const Layout = styled.div<{ $open: boolean }>`
  display: grid;
  grid-template-columns: 320px minmax(0, 1fr);
  height: calc(100dvh - var(--nav-height) - 64px - 56px);
  overflow: hidden;
  border-radius: var(--radius-lg);
  background: var(--surface);

  @media (max-width: 820px) {
    grid-template-columns: minmax(0, 1fr);
    height: calc(100dvh - var(--nav-height) * 2 - 44px - ${({ $open }) => ($open ? '0px' : '56px')} - env(safe-area-inset-bottom));
    > :${({ $open }) => ($open ? 'first' : 'last')}-child {
      display: none;
    }
  }
`;
const List = styled.nav`
  overflow-y: auto;
  border-right: 1px solid var(--line);

  a {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr) auto;
    align-items: center;
    gap: 12px;
    padding: 13px 16px;
  }
  a:hover {
    background: var(--surface-2);
  }
  a.active {
    background: var(--accent-soft);
  }
  strong,
  span.preview {
    display: block;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .preview {
    color: var(--ink-2);
    font-size: var(--text-sm);
  }
`;
const Count = styled.span`
  min-width: 21px;
  padding: 0 6px;
  border-radius: 11px;
  background: var(--accent);
  color: var(--on-accent);
  font-size: 0.75rem;
  font-weight: 700;
  line-height: 21px;
  text-align: center;
`;
const Panel = styled.section`
  display: flex;
  flex-direction: column;
  min-height: 0;
`;
const Head = styled.header`
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 16px;
  border-bottom: 1px solid var(--line);
  font-weight: 650;

  > .person {
    display: flex;
    flex: 1;
    align-items: center;
    gap: 10px;
    min-width: 0;
    overflow-wrap: anywhere;
  }
  .back {
    margin-left: -10px;
    @media (min-width: 821px) {
      display: none;
    }
  }
`;
/* o que está em negociação com esta pessoa fica à vista enquanto se conversa */
const Running = styled.div`
  max-height: 34%;
  overflow-y: auto;
  border-bottom: 1px solid var(--line);
`;
const TabsBox = styled.div<{ $open: boolean }>`
  @media (max-width: 820px) {
    display: ${({ $open }) => ($open ? 'none' : 'block')};
  }
`;
/* invertida: a conversa nasce no fim e não pula quando entram mensagens antigas */
const Thread = styled.div`
  display: flex;
  flex: 1;
  flex-direction: column-reverse;
  gap: 10px;
  overflow-y: auto;
  padding: 16px;
`;
const Bubble = styled.div<{ $mine: boolean }>`
  align-self: ${({ $mine }) => ($mine ? 'flex-end' : 'flex-start')};
  max-width: min(75%, 60ch);
  padding: 9px 13px;
  border-radius: 14px;
  background: ${({ $mine }) => ($mine ? 'var(--accent)' : 'var(--surface-2)')};
  color: ${({ $mine }) => ($mine ? 'var(--on-accent)' : 'var(--ink)')};
  overflow-wrap: anywhere;
  white-space: pre-line;

  time {
    display: block;
    margin-top: 2px;
    font-size: 0.6875rem;
    opacity: 0.85;
  }
`;
const Composer = styled.form`
  display: grid;
  grid-template-columns: 1fr auto;
  gap: 8px;
  padding: 12px 16px;
  border-top: 1px solid var(--line);
`;

function Chat({ userId }: { userId: string }) {
  const { t, locale } = useT();
  const { notifyError } = useFeedback();
  const queryClient = useQueryClient();
  // "Eu tenho esta" já traz a mensagem escrita; quem manda é a pessoa
  const [params, setParams] = useSearchParams();
  const [text, setText] = useState(() => (params.get('texto') ?? '').slice(0, 2000));
  const person = useQuery({ queryKey: ['user', userId], queryFn: () => api.fetchUser(userId), select: (d) => d.user });
  const running = useDeals(userId).data?.filter((d) => ['open', 'accepted', 'problem'].includes(d.status)) ?? [];
  const thread = useInfiniteQuery({
    queryKey: ['thread', userId],
    queryFn: ({ pageParam }) => api.fetchThread(userId, pageParam),
    initialPageParam: null as string | null,
    getNextPageParam: (page) => (page.hasMore ? page.messages[0].id : null),
    refetchInterval: 4000,
  });
  // cada página vem em ordem cronológica; a tela quer da mais nova pra mais antiga
  const messages = thread.data?.pages.flatMap((p) => [...p.messages].reverse()) ?? [];

  // abrir a conversa (ou receber algo nela) marca como lida no servidor
  const lastId = messages[0]?.id;
  useEffect(() => {
    if (!lastId) return;
    queryClient.invalidateQueries({ queryKey: ['unread'] });
    queryClient.invalidateQueries({ queryKey: ['conversations'] });
  }, [lastId, queryClient]);

  const send = useMutation({
    mutationFn: (value: string) => api.sendMessage(userId, value),
    onSuccess: () => {
      setText('');
      if (params.size) setParams({}, { replace: true });
      return queryClient.invalidateQueries({ queryKey: ['thread', userId] });
    },
    onError: notifyError,
  });

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (text.trim() && !send.isPending) send.mutate(text.trim());
  }

  if (person.isError) return <ErrorState error={person.error} onRetry={person.refetch} />;
  return (
    <>
      <Head>
        <IconButton as={Link} {...{ to: '/mensagens' }} className="back" aria-label={t('common.back')}>
          <ArrowLeftIcon />
        </IconButton>
        {person.data && (
          <Link className="person" to={`/pessoas/${userId}`}>
            <Avatar person={person.data} size={36} />
            {person.data.name}
          </Link>
        )}
        <ButtonLink to={`/negociar/${userId}`}>{t('deal.negotiate')}</ButtonLink>
      </Head>
      {running.length > 0 && (
        <Running>
          {running.map((d) => (
            <DealLine key={d.id} deal={d} showName={false} />
          ))}
        </Running>
      )}
      <Thread tabIndex={0} aria-label={t('nav.messages')}>
        {thread.isPending && <Loading />}
        {thread.isError && !messages.length && <ErrorState error={thread.error} onRetry={thread.refetch} />}
        {thread.isSuccess && !messages.length && <EmptyState>{t('messages.none')}</EmptyState>}
        {messages.map((m) => (
          <Bubble key={m.id} $mine={m.fromMe}>
            {m.text}
            <time dateTime={new Date(m.createdAt).toISOString()}>{formatDateTime(m.createdAt, locale)}</time>
          </Bubble>
        ))}
        {thread.hasNextPage && (
          <Button $variant="quiet" onClick={() => thread.fetchNextPage()} disabled={thread.isFetchingNextPage}>
            {t('messages.older')}
          </Button>
        )}
      </Thread>
      <Composer onSubmit={handleSubmit}>
        <Input value={text} onChange={(e) => setText(e.target.value)} maxLength={2000} placeholder={t('messages.placeholder')} aria-label={t('messages.placeholder')} />
        <Button $variant="solid" disabled={!text.trim() || send.isPending} aria-label={t('messages.send')}>
          <SendIcon size={18} />
        </Button>
      </Composer>
    </>
  );
}

export function MessagesPage() {
  const { userId } = useParams();
  const { t } = useT();
  const conversations = useQuery({
    queryKey: ['conversations'],
    queryFn: api.fetchConversations,
    select: (d) => d.conversations,
    refetchInterval: 10_000,
  });
  return (
    <>
      <h1 className="sr-only">{t('nav.messages')}</h1>
      <TabsBox $open={!!userId}>
        <TalkTabs />
      </TabsBox>
      <Layout $open={!!userId}>
        <List aria-label={t('nav.messages')}>
          {conversations.isPending && <Loading />}
          {conversations.isError && !conversations.data && <ErrorState error={conversations.error} onRetry={conversations.refetch} />}
          {conversations.data?.length === 0 && <EmptyState>{t('messages.empty')}</EmptyState>}
          {conversations.data?.map((c) => (
            <NavLink key={c.user.id} to={`/mensagens/${c.user.id}`}>
              <Avatar person={c.user} size={44} />
              <div>
                <strong>{c.user.name}</strong>
                <span className="preview">
                  {c.lastMessageFromMe && `${t('common.you')}: `}
                  {c.lastMessageText}
                </span>
              </div>
              {c.unreadCount > 0 && <Count>{c.unreadCount}</Count>}
            </NavLink>
          ))}
        </List>
        <Panel>{userId ? <Chat key={userId} userId={userId} /> : <EmptyState>{t('messages.select')}</EmptyState>}</Panel>
      </Layout>
    </>
  );
}
