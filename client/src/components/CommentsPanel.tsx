import { useEffect, useState } from 'react';
import styled from 'styled-components';
import type { Comment } from '@/types';
import * as api from '@/utils/api';
import { useT } from '@/contexts/LocaleContext';
import { CloseIcon } from '@/components/icons';

const Wrap = styled.div`
  margin-top: 18px;
  border-top: 1px solid var(--border-hairline);
  padding-top: 16px;
`;

const Title = styled.div`
  font-size: 11px;
  text-transform: uppercase;
  letter-spacing: 0.6px;
  font-weight: 700;
  color: var(--text-tertiary);
  margin-bottom: 12px;
`;

const List = styled.div`
  display: flex;
  flex-direction: column;
  gap: 12px;
  max-height: 260px;
  overflow-y: auto;
  margin-bottom: 12px;
`;

const Row = styled.div`
  display: flex;
  gap: 9px;
`;

const Avatar = styled.div<{ $img: string | null; $color: string }>`
  width: 28px;
  height: 28px;
  border-radius: 50%;
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 10px;
  font-weight: 700;
  color: #fff;
  background: ${({ $img, $color }) => ($img ? `url(${$img})` : $color)};
  background-size: cover;
  background-position: center;
`;

const Bubble = styled.div`
  background: var(--surface-2);
  border-radius: var(--radius-md);
  padding: 8px 11px;
  flex: 1;
  position: relative;
`;

const Author = styled.span`
  font-size: 12px;
  font-weight: 700;
  margin-right: 6px;
`;

const Text = styled.span`
  font-size: 12.5px;
  color: var(--text-secondary);
  line-height: 1.4;
  word-break: break-word;
`;

const DeleteBtn = styled.button`
  position: absolute;
  top: 6px;
  right: 6px;
  background: none;
  border: none;
  color: var(--text-tertiary);
  cursor: pointer;
  opacity: 0;
  transition: opacity 0.15s;

  ${Bubble}:hover & {
    opacity: 1;
  }
  &:hover {
    color: var(--danger);
  }
`;

const EmptyMsg = styled.div`
  font-size: 12px;
  color: var(--text-tertiary);
  padding: 6px 0;
`;

const Form = styled.form`
  display: flex;
  gap: 8px;
`;

const Input = styled.input`
  flex: 1;
  background: var(--surface-2);
  border: 1px solid var(--border-hairline);
  border-radius: var(--radius-md);
  padding: 9px 12px;
  font-size: 13px;
  color: var(--text-primary);
  outline: none;

  &:focus {
    border-color: var(--accent);
  }
`;

const SendBtn = styled.button`
  background: var(--accent);
  color: var(--text-on-accent);
  border: none;
  border-radius: var(--radius-md);
  padding: 0 16px;
  font-size: 12.5px;
  font-weight: 700;
  cursor: pointer;

  &:disabled {
    opacity: var(--opacity-disabled);
    cursor: default;
  }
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

interface CommentsPanelProps {
  shirtId: string;
  onCountChange?: (count: number) => void;
}

export function CommentsPanel({ shirtId, onCountChange }: CommentsPanelProps) {
  const { t } = useT();
  const [comments, setComments] = useState<Comment[]>([]);
  const [loading, setLoading] = useState(true);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    api
      .fetchComments(shirtId)
      .then((res) => {
        if (!cancelled) setComments(res.comments);
      })
      .catch((e) => console.error('Falha ao carregar comentários', e))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [shirtId]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const value = text.trim();
    if (!value || sending) return;
    setSending(true);
    try {
      const res = await api.postComment(shirtId, value);
      setComments((prev) => [...prev, res.comment]);
      setText('');
      onCountChange?.(res.commentCount);
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Não foi possível comentar.');
    } finally {
      setSending(false);
    }
  }

  async function handleDelete(commentId: string) {
    if (!confirm(t('comments.confirmDelete'))) return;
    try {
      const res = await api.deleteComment(shirtId, commentId);
      setComments((prev) => prev.filter((c) => c.id !== commentId));
      onCountChange?.(res.commentCount);
    } catch (err) {
      console.error('Falha ao apagar comentário', err);
    }
  }

  return (
    <Wrap>
      <Title>{t('comments.title')}</Title>

      <List>
        {loading && <EmptyMsg>{t('comments.loading')}</EmptyMsg>}
        {!loading && comments.length === 0 && <EmptyMsg>{t('comments.empty')}</EmptyMsg>}
        {comments.map((c) => (
          <Row key={c.id}>
            <Avatar $img={c.authorAvatar} $color={colorFor(c.authorId)}>
              {!c.authorAvatar && initials(c.authorName)}
            </Avatar>
            <Bubble>
              <Author>{c.authorName}</Author>
              <Text>{c.text}</Text>
              {c.isMine && (
                <DeleteBtn onClick={() => handleDelete(c.id)} title={t('common.delete')}>
                  <CloseIcon size={12} />
                </DeleteBtn>
              )}
            </Bubble>
          </Row>
        ))}
      </List>

      <Form onSubmit={handleSubmit}>
        <Input
          type="text"
          placeholder={t('comments.placeholder')}
          value={text}
          onChange={(e) => setText(e.target.value)}
          maxLength={500}
        />
        <SendBtn type="submit" disabled={!text.trim() || sending}>
          {t('comments.send')}
        </SendBtn>
      </Form>
    </Wrap>
  );
}
