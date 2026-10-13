import { useEffect, useRef, useState } from 'react';
import styled from 'styled-components';
import type { ChatMessage, Conversation } from '@/types';
import * as api from '@/utils/api';
import { useT } from '@/contexts/LocaleContext';
import { ArrowLeftIcon, SendIcon } from '@/components/icons';

const Layout = styled.div<{ $threadOpen: boolean }>`
  display: grid;
  grid-template-columns: 300px 1fr;
  gap: 18px;
  height: calc(100vh - 170px);
  min-height: 440px;

  @media (max-width: 720px) {
    grid-template-columns: 1fr;
    height: calc(100vh - 150px);

    .conv-list {
      display: ${({ $threadOpen }) => ($threadOpen ? 'none' : 'flex')};
    }
    .thread-panel {
      display: ${({ $threadOpen }) => ($threadOpen ? 'flex' : 'none')};
    }
  }
`;

const ConvList = styled.div`
  display: flex;
  flex-direction: column;
  background: var(--surface-1);
  border: 1px solid var(--border-hairline);
  border-radius: var(--radius-lg);
  overflow-y: auto;
`;

const ConvItem = styled.button<{ $active: boolean }>`
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 12px 14px;
  background: ${({ $active }) => ($active ? 'var(--surface-hover)' : 'none')};
  border: none;
  border-bottom: 1px solid var(--border-hairline);
  cursor: pointer;
  text-align: left;
  width: 100%;

  &:hover {
    background: var(--surface-hover);
  }
`;

const Avatar = styled.div<{ $img: string | null; $color: string }>`
  width: 40px;
  height: 40px;
  border-radius: 50%;
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 13px;
  font-weight: 700;
  color: #fff;
  background: ${({ $img, $color }) => ($img ? `url(${$img})` : $color)};
  background-size: cover;
  background-position: center;
`;

const ConvInfo = styled.div`
  flex: 1;
  min-width: 0;
`;

const ConvName = styled.div<{ $unread: boolean }>`
  font-size: 13px;
  font-weight: ${({ $unread }) => ($unread ? 800 : 600)};
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
`;

const ConvPreview = styled.div<{ $unread: boolean }>`
  font-size: 11.5px;
  color: ${({ $unread }) => ($unread ? 'var(--text-primary)' : 'var(--text-tertiary)')};
  font-weight: ${({ $unread }) => ($unread ? 700 : 400)};
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  margin-top: 2px;
`;

const UnreadDot = styled.span`
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--accent);
  flex-shrink: 0;
`;

const EmptyList = styled.div`
  padding: 30px 18px;
  text-align: center;
  color: var(--text-tertiary);
  font-size: 12.5px;
  line-height: 1.6;
`;

const ThreadPanel = styled.div`
  display: flex;
  flex-direction: column;
  background: var(--surface-1);
  border: 1px solid var(--border-hairline);
  border-radius: var(--radius-lg);
  overflow: hidden;
`;

const ThreadHeader = styled.div`
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 12px 14px;
  border-bottom: 1px solid var(--border-hairline);
  flex-shrink: 0;
`;

const BackBtn = styled.button`
  display: none;
  background: none;
  border: none;
  color: var(--text-secondary);
  cursor: pointer;
  padding: 4px;

  @media (max-width: 720px) {
    display: flex;
  }
`;

const ThreadName = styled.div`
  font-size: 13.5px;
  font-weight: 700;
`;

const MessageList = styled.div`
  flex: 1;
  overflow-y: auto;
  padding: 16px;
  display: flex;
  flex-direction: column;
  gap: 8px;
`;

const Bubble = styled.div<{ $mine: boolean }>`
  max-width: 72%;
  align-self: ${({ $mine }) => ($mine ? 'flex-end' : 'flex-start')};
  background: ${({ $mine }) => ($mine ? 'var(--accent)' : 'var(--surface-2)')};
  color: ${({ $mine }) => ($mine ? 'var(--text-on-accent)' : 'var(--text-primary)')};
  padding: 8px 12px;
  border-radius: var(--radius-md);
  font-size: 13px;
  line-height: 1.45;
  word-break: break-word;
`;

const Timestamp = styled.div<{ $mine: boolean }>`
  font-size: 10px;
  color: var(--text-tertiary);
  margin-top: 2px;
  align-self: ${({ $mine }) => ($mine ? 'flex-end' : 'flex-start')};
`;

const ComposerForm = styled.form`
  display: flex;
  gap: 8px;
  padding: 12px;
  border-top: 1px solid var(--border-hairline);
  flex-shrink: 0;
`;

const Input = styled.input`
  flex: 1;
  background: var(--surface-2);
  border: 1px solid var(--border-hairline);
  border-radius: var(--radius-md);
  padding: 10px 13px;
  font-size: 13.5px;
  color: var(--text-primary);
  outline: none;

  &:focus {
    border-color: var(--accent);
  }
`;

const SendBtn = styled.button`
  display: flex;
  align-items: center;
  justify-content: center;
  width: 40px;
  height: 40px;
  border-radius: 50%;
  background: var(--accent);
  color: var(--text-on-accent);
  border: none;
  cursor: pointer;
  flex-shrink: 0;

  &:disabled {
    opacity: var(--opacity-disabled);
    cursor: default;
  }
`;

const CenteredMsg = styled.div`
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--text-tertiary);
  font-size: 13px;
  text-align: center;
  padding: 20px;
`;

const AVATAR_COLORS = ['#d9a55f', '#5b93ff', '#ef5468', '#3ecf8e', '#e8c468', '#9a7fd1', '#4fb8c9', '#e08a5c'];
function colorFor(id: string) {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
  return AVATAR_COLORS[h % AVATAR_COLORS.length];
}
function initials(name: string) {
  return name.split(' ').map((p) => p[0]).slice(0, 2).join('').toUpperCase();
}
function formatTime(ts: number, locale: string) {
  return new Date(ts).toLocaleString(locale, { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
}

interface MessagesViewProps {
  initialUserId: string | null;
  onConsumedInitial: () => void;
}

export function MessagesView({ initialUserId, onConsumedInitial }: MessagesViewProps) {
  const { t, locale } = useT();
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
  const [selectedName, setSelectedName] = useState<string>('');
  const [selectedAvatar, setSelectedAvatar] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const listEndRef = useRef<HTMLDivElement>(null);

  function loadConversations() {
    api
      .fetchConversations()
      .then((res) => setConversations(res.conversations))
      .catch((e) => console.error('Falha ao carregar conversas', e));
  }

  useEffect(() => {
    loadConversations();
    const interval = setInterval(loadConversations, 10000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    if (initialUserId) {
      setSelectedUserId(initialUserId);
      const existing = conversations.find((c) => c.userId === initialUserId);
      if (existing) {
        setSelectedName(existing.userName);
        setSelectedAvatar(existing.userAvatar);
      } else {
        api
          .fetchPublicUser(initialUserId)
          .then((res) => {
            setSelectedName(res.user.name);
            setSelectedAvatar(res.user.avatar);
          })
          .catch((e) => console.error('Falha ao carregar usuário', e));
      }
      onConsumedInitial();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialUserId]);

  function loadThread(userId: string) {
    api
      .fetchThread(userId)
      .then((res) => setMessages(res.messages))
      .catch((e) => console.error('Falha ao carregar conversa', e));
  }

  useEffect(() => {
    if (!selectedUserId) return;
    loadThread(selectedUserId);
    const interval = setInterval(() => loadThread(selectedUserId), 4000);
    return () => clearInterval(interval);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedUserId]);

  useEffect(() => {
    listEndRef.current?.scrollIntoView({ block: 'end' });
  }, [messages]);

  function selectConversation(c: Conversation) {
    setSelectedUserId(c.userId);
    setSelectedName(c.userName);
    setSelectedAvatar(c.userAvatar);
    setConversations((prev) => prev.map((x) => (x.userId === c.userId ? { ...x, unreadCount: 0 } : x)));
  }

  async function handleSend(e: React.FormEvent) {
    e.preventDefault();
    const value = text.trim();
    if (!value || !selectedUserId || sending) return;
    setSending(true);
    try {
      const res = await api.sendMessage(selectedUserId, value);
      setMessages((prev) => [...prev, res.message]);
      setText('');
      loadConversations();
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Não foi possível enviar a mensagem.');
    } finally {
      setSending(false);
    }
  }

  return (
    <Layout $threadOpen={!!selectedUserId}>
      <ConvList className="conv-list">
        {conversations.length === 0 && (
          <EmptyList>
            {t('messages.empty')}
            <br />
            {t('messages.emptyHint')}
          </EmptyList>
        )}
        {conversations.map((c) => (
          <ConvItem key={c.userId} $active={c.userId === selectedUserId} onClick={() => selectConversation(c)}>
            <Avatar $img={c.userAvatar} $color={colorFor(c.userId)}>
              {!c.userAvatar && initials(c.userName)}
            </Avatar>
            <ConvInfo>
              <ConvName $unread={c.unreadCount > 0}>{c.userName}</ConvName>
              <ConvPreview $unread={c.unreadCount > 0}>
                {c.lastMessageFromMe ? `${t('common.you')}: ` : ''}
                {c.lastMessageText}
              </ConvPreview>
            </ConvInfo>
            {c.unreadCount > 0 && <UnreadDot />}
          </ConvItem>
        ))}
      </ConvList>

      <ThreadPanel className="thread-panel">
        {!selectedUserId && <CenteredMsg>{t('messages.selectConversation')}</CenteredMsg>}
        {selectedUserId && (
          <>
            <ThreadHeader>
              <BackBtn onClick={() => setSelectedUserId(null)}>
                <ArrowLeftIcon size={18} />
              </BackBtn>
              <Avatar $img={selectedAvatar} $color={colorFor(selectedUserId)}>
                {!selectedAvatar && initials(selectedName)}
              </Avatar>
              <ThreadName>{selectedName}</ThreadName>
            </ThreadHeader>

            <MessageList>
              {messages.length === 0 && <CenteredMsg>{t('messages.noMessagesYet')}</CenteredMsg>}
              {messages.map((m) => (
                <div key={m.id} style={{ display: 'flex', flexDirection: 'column' }}>
                  <Bubble $mine={m.fromMe}>{m.text}</Bubble>
                  <Timestamp $mine={m.fromMe}>{formatTime(m.createdAt, locale)}</Timestamp>
                </div>
              ))}
              <div ref={listEndRef} />
            </MessageList>

            <ComposerForm onSubmit={handleSend}>
              <Input
                type="text"
                placeholder={t('messages.placeholder')}
                value={text}
                onChange={(e) => setText(e.target.value)}
                maxLength={2000}
              />
              <SendBtn type="submit" disabled={!text.trim() || sending}>
                <SendIcon size={17} />
              </SendBtn>
            </ComposerForm>
          </>
        )}
      </ThreadPanel>
    </Layout>
  );
}
