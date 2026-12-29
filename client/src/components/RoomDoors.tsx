import { Link } from 'react-router-dom';
import styled from 'styled-components';
import type { RoomCard } from '@/types';
import { mediaUrl } from '@/utils/api';
import { WALLS } from '@/utils/rooms';
import { useT } from '@/contexts/LocaleContext';
import { useOrderRooms, useRooms } from '@/hooks/rooms';
import { ButtonLink, IconButton } from '@/components/ui';
import { ArrowLeftIcon, LockIcon, UsersIcon } from '@/components/icons';

const Section = styled.section`
  margin-bottom: 44px;

  > header {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 8px 16px;
    margin-bottom: 16px;
  }
  > p {
    max-width: 60ch;
    color: var(--ink-2);
  }
  ul {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(min(100%, 270px), 1fr));
    gap: 24px;
    margin: 0;
    padding: 0;
    list-style: none;
  }
`;
/** A sala vista da porta: parede na cor dela, as primeiras camisas e o piso. */
const RoomView = styled.div`
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 10px;
  height: 168px;
  padding: 0 18px 22px;
  border-bottom: 14px solid #6d4c33;
  border-radius: var(--radius-photo);
  box-shadow: inset 0 -40px 40px -30px rgba(0, 0, 0, 0.35), inset 0 60px 60px -40px rgba(255, 236, 205, 0.28);
  transition: filter 0.2s;

  a:hover > & {
    filter: brightness(1.12);
  }
  span {
    flex: 0 1 68px;
    aspect-ratio: 4 / 5;
    overflow: hidden;
    border-radius: 2px;
    box-shadow: 0 6px 10px rgba(0, 0, 0, 0.35);
  }
  img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }
`;
const Caption = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: 42px;
  margin-top: 8px;

  > div {
    flex: 1;
    min-width: 0;
  }
  a {
    display: block;
    overflow-wrap: anywhere;
    font-weight: 650;
    line-height: 1.3;
  }
  small {
    display: flex;
    align-items: center;
    gap: 6px;
    color: var(--ink-2);
    font-size: var(--text-sm);
  }
`;

export const Door = ({ room }: { room: Pick<RoomCard, 'wall' | 'covers'> }) => (
  <RoomView style={{ background: WALLS[room.wall].color }}>
    {room.covers.map((c, k) => (
      <span key={k} style={{ background: c.color ?? 'var(--surface-2)' }}>
        {c.thumb && <img src={mediaUrl(c.thumb)} alt="" loading="lazy" />}
      </span>
    ))}
  </RoomView>
);

/** As salas do museu de alguém. `own` libera criar e mudar a ordem. */
export function RoomDoors({ owner, own, canCreate }: { owner: string; own: boolean; canCreate: boolean }) {
  const { t } = useT();
  const rooms = useRooms(owner).data ?? [];
  const order = useOrderRooms(owner);
  if (!rooms.length && (!own || !canCreate)) return null;

  function move(from: number, by: number) {
    const ids = rooms.map((r) => r.id);
    [ids[from], ids[from + by]] = [ids[from + by], ids[from]];
    order.mutate(ids);
  }
  const door = (room: RoomCard, i: number) => {
    const Icon = { public: null, friends: UsersIcon, private: LockIcon }[room.visibility];
    return (
      <li key={room.id}>
        <Link to={`/salas/${room.id}`} aria-hidden tabIndex={-1}>
          <Door room={room} />
        </Link>
        <Caption>
          <div>
            <Link to={`/salas/${room.id}`}>{room.name}</Link>
            <small>
              {room.count === 1 ? t('collection.countOne') : t('collection.count', { n: room.count })}
              {own && Icon && (
                <span title={t(`visibility.${room.visibility}`)}>
                  <Icon size={14} />
                  <span className="sr-only">{t(`visibility.${room.visibility}`)}</span>
                </span>
              )}
            </small>
          </div>
          {own && rooms.length > 1 && (
            <>
              <IconButton disabled={!i || order.isPending} aria-label={t('rooms.before', { name: room.name })} onClick={() => move(i, -1)}>
                <ArrowLeftIcon size={18} />
              </IconButton>
              <IconButton disabled={i === rooms.length - 1 || order.isPending} aria-label={t('rooms.after', { name: room.name })} onClick={() => move(i, 1)} style={{ transform: 'scaleX(-1)' }}>
                <ArrowLeftIcon size={18} />
              </IconButton>
            </>
          )}
        </Caption>
      </li>
    );
  };
  return (
    <Section>
      <header>
        <h2>{t('rooms.title')}</h2>
        {own && canCreate && <ButtonLink to="/salas/nova">{t('rooms.create')}</ButtonLink>}
      </header>
      {rooms.length ? <ul>{rooms.map(door)}</ul> : <p>{t('rooms.empty')}</p>}
    </Section>
  );
}
