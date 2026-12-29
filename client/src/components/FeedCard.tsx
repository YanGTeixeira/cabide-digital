import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import styled from 'styled-components';
import type { FeedItem, FeedRoom, FeedShirt, FeedWish, Person, Post } from '@/types';
import * as api from '@/utils/api';
import { formatPrice, timeAgo } from '@/utils/format';
import { useFeedback } from '@/contexts/FeedbackContext';
import { useT } from '@/contexts/LocaleContext';
import { useViewAs } from '@/contexts/ViewAsContext';
import { useDeletePost } from '@/hooks/posts';
import { Avatar, ButtonLink, IconButton } from '@/components/ui';
import { Comments, useComments } from '@/components/Comments';
import { ActionButton, LikeButton } from '@/components/LikeButton';
import { PostPhotos } from '@/components/PostPhotos';
import { Door } from '@/components/RoomDoors';
import { ReportButton } from '@/components/ReportButton';
import { useWishName } from '@/components/WishTile';
import { CommentIcon, ShirtIcon, TrashIcon, UsersIcon } from '@/components/icons';

const Card = styled.article`
  overflow: hidden;
  border-radius: var(--radius-lg);
  background: var(--surface);
`;
const Head = styled.header`
  display: flex;
  align-items: center;
  gap: 11px;
  padding: 13px 8px 13px 16px;

  > div {
    flex: 1;
    min-width: 0;
    line-height: 1.35;
  }
  a {
    overflow-wrap: anywhere;
    font-weight: 650;
  }
  div > a:hover {
    text-decoration: underline;
  }
  small {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0 8px;
    color: var(--ink-2);
    font-size: var(--text-sm);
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
  padding: 14px 16px 4px;

  p {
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
const Words = styled.p<{ $short: boolean }>`
  padding: 0 16px;
  overflow-wrap: anywhere;
  white-space: pre-line;
  /* sem foto, o texto é a publicação */
  font-size: ${({ $short }) => ($short ? 'var(--text-lg)' : 'inherit')};
  line-height: 1.5;
`;
const Attached = styled(Link)`
  display: flex;
  align-items: center;
  gap: 12px;
  margin: 12px 16px 0;
  padding: 8px;
  border-radius: var(--radius);
  background: var(--bg);

  img {
    width: 48px;
    height: 60px;
    border-radius: var(--radius-photo);
    object-fit: cover;
  }
  b {
    display: block;
    overflow-wrap: anywhere;
    line-height: 1.3;
  }
  &:hover b {
    text-decoration: underline;
  }
  small {
    color: var(--ink-2);
    font-size: var(--text-sm);
  }
`;
const Offer = styled.div<{ $status: 'venda' | 'troca' }>`
  color: var(${({ $status }) => ($status === 'venda' ? '--sale' : '--trade')});
  font-weight: 700;
`;
const Foot = styled.div`
  display: flex;
  align-items: center;
  gap: 4px;
  min-height: 12px;
  padding: 4px 16px 8px 6px;

  > a:last-child {
    margin-left: auto;
  }
`;
const Talk = styled.div`
  padding: 0 16px 16px;

  ul {
    margin-top: 4px;
  }
`;
/** Várias camisas de uma vez, penduradas no trilho; as procuradas deixam o lugar vazio. */
const Hanging = styled.ul`
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 10px;
  margin: 4px 0 0;
  padding: 0 16px 6px;
  list-style: none;
  background: linear-gradient(var(--steel), var(--steel)) 0 6px / 100% 3px no-repeat;

  a {
    display: block;
  }
  svg.hook {
    display: block;
    margin: 0 auto -1px;
    color: var(--ink-2);
  }
  .piece {
    position: relative;
    display: grid;
    place-items: center;
    aspect-ratio: 4 / 5;
    overflow: hidden;
    border-radius: var(--radius-photo);
    background: var(--surface-2);
    color: var(--steel);
  }
  .piece.wanted {
    border: 2px dashed var(--steel);
    background: none;
  }
  img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }
  .rest {
    position: absolute;
    inset: 0;
    display: grid;
    place-items: center;
    background: rgba(12, 17, 21, 0.68);
    color: #fff;
    font-size: var(--text-xl);
    font-weight: 700;
  }
  small {
    display: block;
    margin-top: 6px;
    overflow: hidden;
    color: var(--ink-2);
    font-size: var(--text-sm);
    text-overflow: ellipsis;
    white-space: nowrap;
  }
`;
const WishRow = styled.div`
  display: grid;
  grid-template-columns: 120px minmax(0, 1fr);
  gap: 16px;
  padding: 0 16px 8px;

  .place {
    display: grid;
    place-items: center;
    aspect-ratio: 4 / 5;
    overflow: hidden;
    border: 2px dashed var(--steel);
    border-radius: var(--radius-photo);
    color: var(--steel);
  }
  img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }
  p {
    margin-top: 4px;
    color: var(--ink-2);
    overflow-wrap: anywhere;
    white-space: pre-line;
  }
  .must {
    color: var(--accent-text);
    font-weight: 700;
  }
  a {
    margin-top: 12px;
  }
`;
const RoomLink = styled(Link)`
  display: block;
  padding: 0 16px 16px;

  h2 {
    margin-top: 10px;
    overflow-wrap: anywhere;
  }
  small {
    color: var(--ink-2);
    font-size: var(--text-sm);
  }
`;

const profileOf = (owner: Person, isMine: boolean) => (isMine ? '/perfil' : `/pessoas/${owner.id}`);

function Top({ owner, isMine, createdAt, what, children }: { owner: Person; isMine: boolean; createdAt: number | string; what?: ReactNode; children?: ReactNode }) {
  const { t, locale } = useT();
  const at = new Date(createdAt);
  return (
    <Head>
      <Link to={profileOf(owner, isMine)} tabIndex={-1} aria-hidden>
        <Avatar person={owner} />
      </Link>
      <div>
        <Link to={profileOf(owner, isMine)}>{owner.name}</Link>
        {isMine && ` (${t('common.you')})`}
        <small>
          {what && <span>{what}</span>}
          <time dateTime={at.toISOString()}>{timeAgo(at.getTime(), locale)}</time>
        </small>
      </div>
      {children}
    </Head>
  );
}

/** Curtir, comentar ali mesmo e o que mais o cartão oferecer. */
function Reactions({ on, item, start = false, children }: { on: api.Target; item: Pick<Post, 'id' | 'likedByMe' | 'likeCount' | 'commentCount'>; start?: boolean; children?: ReactNode }) {
  const { t } = useT();
  const [open, setOpen] = useState(start);
  const comments = useComments(on, item.id, open);
  const count = comments.data?.length ?? item.commentCount;
  return (
    <>
      <Foot>
        <LikeButton on={on} item={item} />
        <ActionButton aria-expanded={open} aria-label={`${t('comments.title')}: ${count}`} onClick={() => setOpen(!open)}>
          <CommentIcon size={20} />
          {count}
        </ActionButton>
        {children}
      </Foot>
      {open && (
        <Talk>
          <Comments on={on} id={item.id} quiet />
        </Talk>
      )}
    </>
  );
}

function ShirtCard({ item }: { item: FeedShirt }) {
  const { t, locale } = useT();
  const { viewAs } = useViewAs();
  const url = `/camisas/${item.id}`;
  return (
    <Card>
      <Top {...item} />
      <Link to={url}>
        <Photo style={item.color ? { background: item.color } : undefined}>
          {item.image && <img src={api.mediaUrl(item.image)} alt={item.name} loading="lazy" decoding="async" />}
        </Photo>
        <Body>
          <h2>{item.name}</h2>
          <div className="meta">{[item.team, item.year].filter(Boolean).join(', ')}</div>
          {item.status !== 'colecao' && (
            <Offer $status={item.status}>
              {t(`status.${item.status}`)}
              {item.status === 'venda' && item.price != null && `: ${formatPrice(item.price, locale)}`}
            </Offer>
          )}
          {item.details && <p className="story">{item.details}</p>}
        </Body>
      </Link>
      <Reactions on="shirts" item={item}>
        {item.status !== 'colecao' && !item.isMine && !item.reserved && !viewAs && <ButtonLink to={`/negociar/${item.owner.id}?camisa=${item.id}`}>{t('deal.negotiate')}</ButtonLink>}
      </Reactions>
    </Card>
  );
}

export function PostCard({ post, open, onDeleted }: { post: Post; open?: boolean; onDeleted?: () => void }) {
  const { t } = useT();
  const { viewAs } = useViewAs();
  const { confirm } = useFeedback();
  const remove = useDeletePost();
  async function handleRemove() {
    if (await confirm({ message: t('post.confirmDelete'), confirmLabel: t('common.delete') })) remove.mutate(post.id, { onSuccess: onDeleted });
  }
  const { shirt } = post;
  return (
    <Card>
      <Top
        {...post}
        what={
          post.visibility === 'friends' && (
            <span title={t('visibility.friends')}>
              <UsersIcon size={14} />
              <span className="sr-only">{t('visibility.friends')}</span>
            </span>
          )
        }
      >
        {post.isMine && !viewAs && (
          <IconButton onClick={handleRemove} disabled={remove.isPending} aria-label={`${t('common.delete')}: ${t('post.title')}`}>
            <TrashIcon size={18} />
          </IconButton>
        )}
        {!post.isMine && <ReportButton icon kind="post" target={post.id} />}
      </Top>
      {post.text && <Words $short={!post.photos.length && !shirt && post.text.length < 140}>{post.text}</Words>}
      <PostPhotos photos={post.photos} />
      {shirt && (
        <Attached to={`/camisas/${shirt.id}`}>
          {shirt.thumb && <img src={api.mediaUrl(shirt.thumb)} alt="" loading="lazy" />}
          <span>
            <b>{shirt.name}</b>
            <small>{[shirt.team, shirt.year].filter(Boolean).join(', ')}</small>
          </span>
        </Attached>
      )}
      <Reactions on="posts" item={post} start={open} />
    </Card>
  );
}

function RoomCardItem({ item }: { item: FeedRoom }) {
  const { t } = useT();
  return (
    <Card>
      <Top {...item} what={t('feed.roomOne')} />
      <RoomLink to={`/salas/${item.id}`}>
        <Door room={item} />
        <h2>{item.name}</h2>
        <small>{item.count === 1 ? t('collection.countOne') : t('collection.count', { n: item.count })}</small>
      </RoomLink>
    </Card>
  );
}

function WishCard({ item }: { item: FeedWish }) {
  const { t, wishName, reply } = useWishName();
  const { viewAs } = useViewAs();
  return (
    <Card>
      <Top {...item} what={t('feed.wishOne')} />
      <WishRow>
        <div className="place">{item.thumb ? <img src={api.mediaUrl(item.thumb)} alt="" loading="lazy" /> : <ShirtIcon size={56} />}</div>
        <div>
          <h2>{wishName(item)}</h2>
          <p>{[item.team, item.size && t('wishes.sizeValue', { size: item.size })].filter(Boolean).join(', ')}</p>
          <p className={item.priority === 3 ? 'must' : undefined}>{t(`wishes.priority.${item.priority}`)}</p>
          {item.note && <p>{item.note}</p>}
          {!item.isMine && !viewAs && <ButtonLink to={reply(item.owner.id, item)}>{t('wishes.have')}</ButtonLink>}
        </div>
      </WishRow>
      <Foot />
    </Card>
  );
}

const Hook = () => (
  <svg className="hook" width="24" height="24" viewBox="0 0 34 34" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden>
    <path d="M12 10a5 5 0 1 1 7.500 4.300c-1.700 1-2.500 1.900-2.500 3.700v3M17 21 5 33M17 21l12 12" />
  </svg>
);
const SHOWN = 4;
export type Album = { kind: 'album'; items: FeedShirt[] | FeedWish[] };
function AlbumCard({ items }: { items: Album['items'] }) {
  const { t, wishName } = useWishName();
  const [first] = items;
  const wanted = first.kind === 'wish';
  const all = wanted ? `/pessoas/${first.owner.id}/procuradas` : profileOf(first.owner, first.isMine);
  const rest = items.length - SHOWN;
  return (
    <Card>
      <Top {...first} what={t(wanted ? 'feed.wishAlbum' : 'feed.shirtAlbum', { n: items.length })} />
      <Hanging>
        {items.slice(0, SHOWN).map((s, i) => {
          const more = rest > 0 && i === SHOWN - 1;
          const name = s.kind === 'wish' ? `${wishName(s)}, ${s.team}` : s.name;
          return (
            <li key={s.id}>
              <Link to={more || s.kind === 'wish' ? all : `/camisas/${s.id}`} aria-label={more ? t('feed.seeAll') : name}>
                <Hook />
                <div className={wanted ? 'piece wanted' : 'piece'}>
                  {s.thumb ? <img src={api.mediaUrl(s.thumb)} alt="" loading="lazy" /> : <ShirtIcon size={40} />}
                  {more && <span className="rest">+{rest + 1}</span>}
                </div>
                <small>{more ? t('feed.seeAll') : name}</small>
              </Link>
            </li>
          );
        })}
      </Hanging>
      <Foot />
    </Card>
  );
}

const DAY = 86_400_000;
const at = (item: FeedItem) => new Date(item.createdAt).getTime();
/**
 * Quem cadastra a coleção de uma vez não toma a tela toda: três ou mais seguidas da mesma
 * pessoa, no intervalo de um dia, viram um cartão. O que está à venda ou para troca fica sozinho.
 */
export function groupFeed(items: FeedItem[]): (FeedItem | Album)[] {
  const out: (FeedItem | Album)[] = [];
  for (let i = 0; i < items.length; ) {
    const first = items[i];
    const joins = (x: FeedItem) => x.kind === first.kind && x.owner.id === first.owner.id && (x.kind === 'wish' || (x.kind === 'shirt' && x.status === 'colecao'));
    let end = i;
    while (end < items.length && joins(items[end]) && at(first) - at(items[end]) < DAY) end++;
    if (end - i >= 3) {
      out.push({ kind: 'album', items: items.slice(i, end) as Album['items'] });
      i = end;
    } else out.push(items[i++]);
  }
  return out;
}

export function FeedCard({ item }: { item: FeedItem | Album }) {
  switch (item.kind) {
    case 'album':
      return <AlbumCard items={item.items} />;
    case 'shirt':
      return <ShirtCard item={item} />;
    case 'room':
      return <RoomCardItem item={item} />;
    case 'wish':
      return <WishCard item={item} />;
    case 'post':
      return <PostCard post={item} />;
  }
}
