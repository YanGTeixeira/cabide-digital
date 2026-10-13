import { useCallback, useEffect, useRef, useState } from 'react';
import styled from 'styled-components';
import type { FeedPost, Shirt } from '@/types';
import { TagChip } from '@/components/ui';
import { HeartIcon, CommentIcon } from '@/components/icons';
import * as api from '@/utils/api';
import { useT } from '@/contexts/LocaleContext';
import { ShirtDetailModal } from '@/components/ShirtDetailModal';

const Wrap = styled.div`
  max-width: 560px;
  margin: 0 auto;
`;

const PostCard = styled.div`
  background: var(--surface-1);
  border: 1px solid var(--border-hairline);
  border-radius: var(--radius-lg);
  margin-bottom: 16px;
  overflow: hidden;
`;

const PostHeader = styled.button`
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 13px 14px;
  background: none;
  border: none;
  cursor: pointer;
  width: 100%;
  text-align: left;

  &:hover {
    background: var(--surface-hover);
  }
`;

const Avatar = styled.div<{ $img: string | null; $color: string }>`
  width: 34px;
  height: 34px;
  border-radius: 50%;
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 12px;
  font-weight: 700;
  color: #fff;
  background: ${({ $img, $color }) => ($img ? `url(${$img})` : $color)};
  background-size: cover;
  background-position: center;
`;

const Who = styled.div`
  flex: 1;
  min-width: 0;
`;

const PostName = styled.div`
  font-size: 13px;
  font-weight: 600;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;

  span {
    color: var(--text-tertiary);
    font-weight: 400;
  }
`;

const PostTime = styled.div`
  font-size: 11px;
  color: var(--text-tertiary);
`;

const Media = styled.div`
  aspect-ratio: 4 / 3;
  display: flex;
  align-items: center;
  justify-content: center;
  position: relative;
  overflow: hidden;
`;

const Thumb = styled.div<{ $img: string | null; $color: string | null }>`
  width: 52%;
  height: 72%;
  background: ${({ $img, $color }) => ($img ? `url(${$img})` : $color || '#3a4a5c')};
  background-size: cover;
  background-position: center;
  filter: drop-shadow(0 10px 18px rgba(0, 0, 0, 0.4));
`;

const Body = styled.div`
  padding: 12px 14px 14px;
`;

const Caption = styled.div`
  font-size: 13px;
  color: var(--text-secondary);
  line-height: 1.5;
`;

const Tags = styled.div`
  display: flex;
  gap: 6px;
  margin-top: 10px;
  flex-wrap: wrap;
`;

const Footer = styled.div`
  display: flex;
  align-items: center;
  gap: 16px;
  padding: 0 14px 14px;
`;

const ActionBtn = styled.button<{ $liked?: boolean }>`
  display: flex;
  align-items: center;
  gap: 6px;
  background: none;
  border: none;
  color: ${({ $liked, theme }) => ($liked ? 'var(--danger)' : 'var(--text-tertiary)')};
  font-size: 12.5px;
  font-weight: 600;
  cursor: pointer;
  padding: 0;

  svg {
    fill: ${({ $liked }) => ($liked ? 'currentColor' : 'none')};
  }

  &:disabled {
    cursor: default;
  }
`;

const Sentinel = styled.div`
  height: 1px;
`;

const EndMsg = styled.div`
  text-align: center;
  padding: 24px 0 8px;
  color: var(--text-tertiary);
  font-size: 12px;
`;

const SpecRow = styled.div`
  display: grid;
  grid-template-columns: auto 1fr;
  justify-content: space-between;
  padding: 7px 0;
  border-bottom: 1px solid var(--border-hairline);
  gap: 10px;
  font-size: 12.5px;

  &:last-child {
    border-bottom: none;
  }

  span:first-child {
    text-transform: uppercase;
    letter-spacing: 0.4px;
    font-size: 10px;
    flex-shrink: 0;
  }

  span:last-child {
    font-weight: 600;
    text-align: right;
  }
`;

const PriceTag = styled.span`
  bottom: 8px;
  left: 8px;
  font-size: 9px;
  text-transform: uppercase;
  letter-spacing: 0.4px;
  padding: 3px 8px;
  border-radius: 6px;
  font-weight: 700;
  z-index: 2;
  background: var(--success);
  color: rgb(4, 22, 12);
`;

const AVATAR_COLORS = ['#d9a55f', '#5b93ff', '#ef5468', '#3ecf8e', '#e8c468', '#9a7fd1', '#4fb8c9', '#e08a5c'];

function initials(name: string) {
  return name.split(' ').map((p) => p[0]).slice(0, 2).join('').toUpperCase();
}
function colorFor(id: string) {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
  return AVATAR_COLORS[h % AVATAR_COLORS.length];
}
function timeAgo(ts: number) {
  const diffH = Math.max(1, Math.floor((Date.now() - ts) / 3_600_000));
  return diffH < 24 ? `${diffH}h` : `${Math.floor(diffH / 24)}d`;
}

export function FeedView({ onOpenProfile }: { onOpenProfile: (userId: string) => void }) {
  const { t } = useT();
  const [posts, setPosts] = useState<FeedPost[]>([]);
  const [cursor, setCursor] = useState<string | null | undefined>(undefined); // undefined = ainda não carregou nada
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);
  const sentinelRef = useRef<HTMLDivElement>(null);

  const loadMore = useCallback(async () => {
    if (loading || done) return;
    setLoading(true);
    try {
      const res = await api.fetchFeed(cursor || undefined);
      setPosts((prev) => [...prev, ...res.posts]);
      setCursor(res.nextCursor);
      if (!res.nextCursor || res.posts.length === 0) setDone(true);
    } catch (e) {
      console.error('Falha ao carregar feed', e);
      setDone(true);
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cursor, loading, done]);

  useEffect(() => {
    loadMore();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const el = sentinelRef.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting) loadMore();
      },
      { rootMargin: '400px' }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [loadMore]);

  async function handleLike(post: FeedPost) {
    setPosts((prev) =>
      prev.map((p) => (p.id === post.id ? { ...p, likedByMe: !p.likedByMe, likeCount: p.likeCount + (p.likedByMe ? -1 : 1) } : p))
    );
    try {
      await api.toggleFeedLike(post.id);
    } catch (e) {
      console.error('Falha ao curtir', e);
    }
  }

  const [openShirt, setOpenShirt] = useState<Shirt | null>(null);

  async function handleOpenPost(postId: string) {
    try {
      const res = await api.fetchFeedPostDetail(postId);
      setOpenShirt(res.shirt);
    } catch (e) {
      console.error('Falha ao abrir post', e);
    }
  }

  return (
    <Wrap>
      {posts.map((post) => (
        <PostCard key={post.id}>
          <PostHeader onClick={() => onOpenProfile(post.ownerId)}>
            <Avatar $img={post.ownerAvatar} $color={colorFor(post.ownerId)}>
              {!post.ownerAvatar && initials(post.ownerName)}
            </Avatar>
            <Who>
              <PostName>
                {post.ownerName}
                {post.isMine && <span> ({t('common.you')})</span>}
              </PostName>
              <PostTime>{timeAgo(post.createdAt)}</PostTime>
            </Who>
          </PostHeader>
          <Media onClick={() => handleOpenPost(post.id)} style={{ cursor: 'pointer' }}>
            <Thumb $img={post.front} $color={post.color} />
          </Media>
          <Body onClick={() => handleOpenPost(post.id)} style={{ cursor: 'pointer' }}>
            <Caption>{post.details || t('feed.defaultCaption', { name: post.name })}</Caption>
            <Tags>
              {post.team && <TagChip>{post.team}</TagChip>}
              {post.year && <TagChip>{post.year}</TagChip>}              
            </Tags>
            <SpecRow style={{ display: post.status === 'venda' ? 'flex' : 'none' }}>
              <span>
                <PriceTag>R$ {post.price || '—'}</PriceTag>
              </span>
            </SpecRow>
          </Body>
          <Footer>
            <ActionBtn $liked={post.likedByMe} onClick={() => handleLike(post)}>
              <HeartIcon size={18} />
              {post.likeCount}
            </ActionBtn>
            <ActionBtn onClick={() => handleOpenPost(post.id)}>
              <CommentIcon size={18} />
              {post.commentCount > 0 ? post.commentCount : t('feed.comment')}
            </ActionBtn>
          </Footer>
        </PostCard>
      ))}

      <ShirtDetailModal open={!!openShirt} shirt={openShirt} onClose={() => setOpenShirt(null)} isOwner={false} />

      <Sentinel ref={sentinelRef} />
      {done && posts.length > 0 && <EndMsg>{t('feed.end')}</EndMsg>}
      {done && posts.length === 0 && <EndMsg>{t('feed.empty')}</EndMsg>}
    </Wrap>
  );
}
