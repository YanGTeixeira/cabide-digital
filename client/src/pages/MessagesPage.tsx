import { Fragment, useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { Link, NavLink, useParams, useSearchParams } from 'react-router-dom';
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import styled from 'styled-components';
import * as api from '@/utils/api';
import type { ChatMessage, UploadedImage } from '@/types';
import { dayLabel, formatTime, timeAgo } from '@/utils/format';
import { useFeedback } from '@/contexts/FeedbackContext';
import { useT } from '@/contexts/LocaleContext';
import { Avatar, Button, ButtonLink, EmptyState, ErrorState, IconButton, Loading } from '@/components/ui';
import { ReportButton } from '@/components/ReportButton';
import { DealLine } from '@/components/DealLine';
import { TalkTabs } from '@/components/TalkTabs';
import { useDeals } from '@/hooks/deals';
import { Lightbox } from '@/components/StoryMedia';
import { ArrowLeftIcon, CameraIcon, CloseIcon, SendIcon } from '@/components/icons';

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
  .when {
    display: grid;
    justify-items: end;
    gap: 4px;
    color: var(--ink-2);
    font-size: 0.75rem;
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
  overflow-y: auto;
  padding: 16px;

  .day {
    align-self: center;
    margin: 18px 0 4px;
    color: var(--ink-2);
    font-size: var(--text-sm);
    font-weight: 600;
  }
`;
/* mensagens seguidas da mesma pessoa ficam juntas, e só a última leva a hora */
const Bubble = styled.div<{ $mine: boolean; $first: boolean }>`
  flex-shrink: 0;
  margin-top: ${({ $first }) => ($first ? '12px' : '3px')};
  align-self: ${({ $mine }) => ($mine ? 'flex-end' : 'flex-start')};
  max-width: min(75%, 60ch);
  padding: 9px 13px;
  border-radius: 14px;
  background: ${({ $mine }) => ($mine ? 'var(--accent)' : 'var(--surface-2)')};
  color: ${({ $mine }) => ($mine ? 'var(--on-accent)' : 'var(--ink)')};
  overflow-wrap: anywhere;
  white-space: pre-line;

  &:has(img) {
    padding: 4px;
  }
  button {
    display: block;
    padding: 0;
    border: 0;
    background: none;
    cursor: zoom-in;
  }
  img {
    min-width: 120px;
    min-height: 90px;
    max-width: 100%;
    max-height: 320px;
    border-radius: 10px;
    object-fit: cover;
  }
  button + p {
    padding: 6px 9px;
  }
`;
const Stamp = styled.small<{ $mine: boolean }>`
  align-self: ${({ $mine }) => ($mine ? 'flex-end' : 'flex-start')};
  padding: 3px 4px 0;
  color: var(--ink-2);
  font-size: 0.75rem;

  button {
    display: inline-grid;
    width: 32px;
    height: 28px;
    margin-left: 4px;
    vertical-align: middle;
  }
  button svg {
    width: 14px;
  }
`;
const Composer = styled.form`
  display: grid;
  grid-template-columns: auto 1fr auto;
  align-items: end;
  gap: 8px;
  padding: 12px 16px;
  border-top: 1px solid var(--line);

  textarea {
    min-height: 44px;
    max-height: 160px;
    padding: 10px 14px;
    border: 1px solid var(--steel);
    border-radius: 22px;
    background: var(--surface);
    font-size: 1rem;
    line-height: 1.4;
    resize: none;
    field-sizing: content;
  }
  textarea::placeholder {
    color: var(--ink-3);
  }
  label {
    cursor: pointer;
  }
  label:focus-within {
    outline: 2px solid var(--accent-text);
  }
  > button {
    min-height: 44px;
  }
  .attached {
    position: relative;
    grid-column: 1 / -1;
    justify-self: start;
  }
  .attached img {
    height: 92px;
    border-radius: 10px;
  }
  .attached button {
    position: absolute;
    top: 4px;
    right: 4px;
    display: grid;
    place-items: center;
    width: 30px;
    height: 30px;
    padding: 0;
    border: 0;
    border-radius: 50%;
    background: rgba(15, 23, 29, 0.72);
    color: #fff;
  }
`;
const GAP = 5 * 60_000;
/** Mesma pessoa, com menos de cinco minutos entre uma e outra. */
const together = (a: ChatMessage | undefined, b: ChatMessage | undefined) => !!a && !!b && a.fromMe === b.fromMe && Math.abs(a.createdAt - b.createdAt) < GAP;
const sameDay = (a: ChatMessage, b: ChatMessage | undefined) => !!b && new Date(a.createdAt).toDateString() === new Date(b.createdAt).toDateString();

function Chat({ userId }: { userId: string }) {
  const { t, locale } = useT();
  const { notifyError } = useFeedback();
  const queryClient = useQueryClient();
  // "Eu tenho esta" já traz a mensagem escrita; quem manda é a pessoa
  const [params, setParams] = useSearchParams();
  const [text, setText] = useState(() => (params.get('texto') ?? '').slice(0, 2000));
  const [photo, setPhoto] = useState<UploadedImage | null>(null);
  const [busy, setBusy] = useState(false);
  const [zoom, setZoom] = useState<ChatMessage['photo']>(null);
  const form = useRef<HTMLFormElement>(null);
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
    mutationFn: () => api.sendMessage(userId, { text: text.trim(), photo: photo?.url ?? null }),
    onSuccess: () => {
      setText('');
      setPhoto(null);
      if (params.size) setParams({}, { replace: true });
      return queryClient.invalidateQueries({ queryKey: ['thread', userId] });
    },
    onError: notifyError,
  });

  const ready = !busy && (!!text.trim() || !!photo);
  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (ready && !send.isPending) send.mutate();
  }
  async function attach(file: File | undefined) {
    if (!file?.type.startsWith('image/') || busy) return;
    setBusy(true);
    try {
      setPhoto(await api.uploadImage(file));
    } catch (error) {
      notifyError(error);
    } finally {
      setBusy(false);
    }
  }
  // no computador Enter manda e Shift+Enter pula linha; no telefone o botão manda
  function handleKey(e: KeyboardEvent) {
    if (e.key !== 'Enter' || e.shiftKey || e.nativeEvent.isComposing || window.matchMedia('(pointer: coarse)').matches) return;
    e.preventDefault();
    form.current?.requestSubmit();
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
        {messages.map((m, i) => {
          const [newer, older] = [messages[i - 1], messages[i + 1]];
          return (
            <Fragment key={m.id}>
              {!together(m, newer) && (
                <Stamp $mine={m.fromMe}>
                  <time dateTime={new Date(m.createdAt).toISOString()}>{formatTime(m.createdAt, locale)}</time>
                  {i === 0 && m.fromMe && m.read && `, ${t('messages.read').toLocaleLowerCase()}`}
                  {!m.fromMe && <ReportButton icon kind="message" target={m.id} />}
                </Stamp>
              )}
              <Bubble $mine={m.fromMe} $first={!together(m, older)}>
                {m.photo && (
                  <button type="button" onClick={() => setZoom(m.photo)} aria-label={t('messages.photo')}>
                    <img src={api.mediaUrl(m.photo.url)} alt="" loading="lazy" />
                  </button>
                )}
                {m.text && <p>{m.text}</p>}
              </Bubble>
              {/* na primeira do que já foi carregado o dia pode ter começado antes */}
              {!sameDay(m, older) && (older || !thread.hasNextPage) && <div className="day">{dayLabel(m.createdAt, locale)}</div>}
            </Fragment>
          );
        })}
        {thread.hasNextPage && (
          <Button $variant="quiet" onClick={() => thread.fetchNextPage()} disabled={thread.isFetchingNextPage}>
            {t('messages.older')}
          </Button>
        )}
      </Thread>
      {zoom && <Lightbox photos={[{ kind: 'photo', caption: '', ...zoom }]} start={0} onClose={() => setZoom(null)} />}
      <Composer ref={form} onSubmit={handleSubmit}>
        {photo && (
          <div className="attached">
            <img src={api.mediaUrl(photo.thumb)} alt="" />
            <button type="button" onClick={() => setPhoto(null)} aria-label={`${t('common.remove')}: ${t('messages.photo')}`}>
              <CloseIcon size={15} />
            </button>
          </div>
        )}
        <IconButton as="label" title={t('messages.addPhoto')}>
          <CameraIcon size={22} />
          <span className="sr-only" role="status">
            {busy && t('shirtForm.uploading')}
          </span>
          <input
            className="sr-only"
            type="file"
            accept="image/*"
            aria-label={t('messages.addPhoto')}
            onChange={(e) => {
              attach(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
        </IconButton>
        <textarea
          rows={1}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={handleKey}
          onPaste={(e) => {
            const file = e.clipboardData.files[0];
            if (!file) return;
            e.preventDefault();
            attach(file);
          }}
          maxLength={2000}
          placeholder={t('messages.sendMessage')}
          aria-label={t('messages.placeholder')}
        />
        <Button $variant="solid" disabled={!ready || send.isPending} aria-label={t('messages.send')}>
          <SendIcon size={18} />
        </Button>
      </Composer>
    </>
  );
}

export function MessagesPage() {
  const { userId } = useParams();
  const { t, locale } = useT();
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
                  {c.lastMessageText || (c.lastMessageIsPhoto && t('messages.photo'))}
                </span>
              </div>
              <div className="when">
                <time dateTime={new Date(c.lastMessageAt).toISOString()}>{timeAgo(c.lastMessageAt, locale)}</time>
                {c.unreadCount > 0 && <Count>{c.unreadCount}</Count>}
              </div>
            </NavLink>
          ))}
        </List>
        <Panel>{userId ? <Chat key={userId} userId={userId} /> : <EmptyState>{t('messages.select')}</EmptyState>}</Panel>
      </Layout>
    </>
  );
}
