import { lazy, Suspense } from 'react';
import { Link, useParams } from 'react-router-dom';
import styled from 'styled-components';
import { WALLS } from '@/utils/rooms';
import { useT } from '@/contexts/LocaleContext';
import { useRoom } from '@/hooks/rooms';
import { ErrorState, Loading } from '@/components/ui';

const Gallery = lazy(() => import('@/components/Gallery'));

/** A sala ocupa a tela toda abaixo do menu. */
const Hall = styled.div`
  position: relative;
  height: clamp(480px, calc(100dvh - var(--nav-height) - var(--preview) - 1px), 940px);
  margin: -32px calc(50% - 50vw) -80px;

  @media (max-width: 820px) {
    height: max(480px, calc(100dvh - var(--nav-height) - var(--preview) - 60px - env(safe-area-inset-bottom)));
    margin-top: -20px;
    margin-bottom: calc(-1 * (var(--nav-height) + 48px + env(safe-area-inset-bottom)) + 60px);
  }
`;
const Signs = styled.nav`
  position: absolute;
  inset: 12px max(16px, calc(50vw - 620px)) auto;
  display: flex;
  justify-content: space-between;
  gap: 8px;

  a {
    padding: 7px 14px;
    overflow: hidden;
    border-radius: 18px;
    background: rgba(248, 246, 241, 0.94);
    color: #1c2329;
    font-weight: 600;
    text-overflow: ellipsis;
    white-space: nowrap;
    &:hover {
      background: #fff;
    }
  }
`;

export function RoomPage() {
  const { id } = useParams();
  const { t } = useT();
  const query = useRoom(id);
  if (query.isPending) return <Loading />;
  if (query.isError) return <ErrorState error={query.error} onRetry={query.refetch} />;
  const { room, owner, next } = query.data;
  return (
    <Hall style={{ background: WALLS[room.wall].color }}>
      <Suspense fallback={<Loading />}>
        <Gallery key={room.id} room={room} next={next}>
          <Signs>
            <Link to={room.isMine ? '/perfil' : `/pessoas/${owner.id}`}>{t('rooms.museumOf', { name: owner.name })}</Link>
            {room.isMine && <Link to={`/salas/${room.id}/editar`}>{t('rooms.edit')}</Link>}
          </Signs>
        </Gallery>
      </Suspense>
    </Hall>
  );
}
