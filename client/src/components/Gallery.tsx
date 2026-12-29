import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import styled from 'styled-components';
import type { NextRoom, Room, RoomItem } from '@/types';
import { mediaUrl } from '@/utils/api';
import { playerOf } from '@/utils/media';
import { WALLS } from '@/utils/rooms';
import { createMuseum, type Museum, type Stop } from '@/three/museum';
import { useT } from '@/contexts/LocaleContext';
import { roomQuery } from '@/hooks/rooms';
import { Button, IconButton } from '@/components/ui';
import { ArrowLeftIcon, LockIcon, TurnIcon } from '@/components/icons';
import { StoryPanel } from '@/components/StoryPanel';

const NARROW = '(max-width: 820px) and (min-height: 521px), (max-width: 559px)';
/** Celular deitado: pouca altura, então o texto fica ao lado, e não embaixo. */
const LYING = '(max-height: 520px) and (min-width: 560px)';

const Stage = styled.div`
  position: relative;
  height: 100%;
  overflow: hidden;
  outline-offset: -4px;
`;
const Layer = styled.div`
  position: absolute;
  inset: 0;

  canvas {
    display: block;
    cursor: grab;
    touch-action: none;
  }
`;
/** Legenda de quem está diante da camisa, ou o texto da entrada. */
const Card = styled.div`
  position: absolute;
  right: max(24px, calc(50vw - 660px));
  bottom: 92px;
  display: grid;
  gap: 10px;
  width: 330px;
  max-height: calc(100% - 180px);
  padding: 20px 22px;
  overflow-y: auto;
  border-radius: 3px;
  /* cartão de museu: é claro também no tema escuro */
  background: rgba(248, 246, 241, 0.97);
  color: #1c2329;
  box-shadow: 0 6px 24px rgba(0, 0, 0, 0.35);
  line-height: 1.5;

  h1 {
    font-size: var(--text-xl);
  }
  h2 {
    font-size: var(--text-lg);
  }
  h1,
  h2,
  p {
    margin: 0;
    overflow-wrap: anywhere;
  }
  p {
    white-space: pre-line;
  }
  .facts {
    color: #4a5560;
    font-size: var(--text-sm);
  }
  button {
    justify-self: start;
    margin-top: 4px;
  }
  @media ${NARROW} {
    right: 12px;
    bottom: 74px;
    left: 12px;
    gap: 6px;
    width: auto;
    max-height: 40%;
    padding: 14px 16px;
  }
  @media ${LYING} {
    right: 12px;
    bottom: 12px;
    gap: 6px;
    width: min(320px, 42%);
    max-height: calc(100% - 24px);
    padding: 14px 16px;
  }
`;
const Walk = styled.div`
  position: absolute;
  right: 0;
  bottom: 24px;
  left: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  pointer-events: none;

  button,
  span {
    background: rgba(248, 246, 241, 0.94);
    color: #1c2329;
    pointer-events: auto;
    &:hover {
      background: #fff;
      color: #1c2329;
    }
  }
  span {
    min-width: 84px;
    padding: 10px 14px;
    border-radius: 21px;
    font-weight: 600;
    font-variant-numeric: tabular-nums;
    text-align: center;
  }
  @media ${NARROW} {
    bottom: 16px;
  }
  @media ${LYING} {
    right: 45%;
    bottom: 12px;
  }
`;
const Side = styled.aside`
  position: absolute;
  inset: 0 0 0 auto;
  width: min(500px, 46%);
  overflow-y: auto;
  overscroll-behavior: contain;
  /* quase opaco de propósito: opaco e com rolagem, o Chromium apaga a camisa atrás */
  background: color-mix(in srgb, var(--surface) 99.6%, transparent);
  color: var(--ink);
  box-shadow: -8px 0 32px rgba(0, 0, 0, 0.35);
  animation: come 0.35s ease-out;

  @keyframes come {
    from {
      transform: translateX(40px);
      opacity: 0;
    }
  }
  @media ${NARROW} {
    inset: auto 0 0;
    width: auto;
    height: 58%;
    border-radius: var(--radius-lg) var(--radius-lg) 0 0;
    @keyframes come {
      from {
        transform: translateY(40px);
        opacity: 0;
      }
    }
  }
  @media (prefers-reduced-motion: reduce) {
    animation: none;
  }
`;
const Turn = styled(Button)`
  position: absolute;
  bottom: 24px;
  left: 24px;
  border-color: transparent;
  background: rgba(248, 246, 241, 0.94);
  color: #1c2329;

  &:hover:not(:disabled) {
    background: #fff;
  }
  @media ${NARROW} {
    bottom: calc(58% + 14px);
    left: 12px;
  }
`;
/** Escurece ao passar pela porta. */
const Shade = styled.div`
  position: absolute;
  inset: 0;
  background: #0b0d0f;
  opacity: 0;
  pointer-events: none;
  transition: opacity 0.75s ease-in 0.2s;

  &[data-on='true'] {
    opacity: 1;
  }
`;
/** Sem WebGL: as mesmas camisas, em fotos. */
const Flat = styled.div`
  position: absolute;
  inset: 64px 0 0;
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(170px, 1fr));
  align-content: start;
  gap: 20px;
  padding: 0 24px 200px;
  overflow-y: auto;

  button {
    padding: 0;
    border: 8px solid #fff;
    background: #fff;
    color: #1c2329;
    font-weight: 600;
  }
  img {
    display: block;
    width: 100%;
    aspect-ratio: 4 / 5;
    margin-bottom: 6px;
    object-fit: cover;
  }
`;

// de volta da camisa, a pessoa continua de onde estava na sala
const leftAt = new Map<string, Stop>();

/** "Taças de 1998: Série C, Citadino" */
function useCupLine() {
  const { t } = useT();
  return ({ cup, cups, shirt }: RoomItem) => cup && cups.length > 0 && t('rooms.cups', { year: shirt.year ?? '', names: cups.map((c) => c.name).join(', ') });
}

function Caption({ item, onOpen }: { item: RoomItem; onOpen: () => void }) {
  const { t } = useT();
  const { shirt, text, story, media } = item;
  const cupLine = useCupLine();
  const photos = media.filter((m) => m.kind === 'photo').length;
  const videos = media.filter((m) => m.kind === 'link' && playerOf(m.url)).length;
  const links = media.length - photos - videos;
  const inside = [
    photos && t(photos === 1 ? 'story.photo' : 'story.photos', { n: photos }),
    videos && t(videos === 1 ? 'story.video' : 'story.videos', { n: videos }),
    links && t(links === 1 ? 'story.link' : 'story.links', { n: links }),
  ].filter(Boolean);
  const facts = [
    [shirt.team, shirt.year].filter(Boolean).join(', '),
    shirt.player && t('rooms.player', { name: [shirt.player, shirt.number].filter(Boolean).join(', ') }),
    shirt.signers.length > 0 && t('rooms.signedBy', { names: shirt.signers.join(', ') }),
    cupLine(item),
  ].filter(Boolean);
  return (
    <>
      <div>
        <h2>{shirt.name}</h2>
        {facts.map((fact, i) => (
          <p key={i} className="facts">
            {fact}
          </p>
        ))}
      </div>
      {text && <p>{text}</p>}
      {shirt.isMine && shirt.visibility !== 'public' && (
        <p className="facts">
          <LockIcon size={13} /> {t(`rooms.only.${shirt.visibility}`)}
        </p>
      )}
      <Button $variant="solid" onClick={onOpen}>
        {t(story || media.length ? 'story.open' : 'story.openPlain')}
      </Button>
      {inside.length > 0 && <p className="facts">{inside.join(', ')}</p>}
    </>
  );
}

export default function Gallery({ room, next, children }: { room: Room; next: NextRoom | null; children?: ReactNode }) {
  const { t } = useT();
  const navigate = useNavigate();
  const location = useLocation();
  const queryClient = useQueryClient();
  const [params, setParams] = useSearchParams();
  const paneRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const coverRef = useRef<HTMLDivElement>(null);
  const museum = useRef<Museum | null>(null);
  const [flat, setFlat] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const { items } = room;
  const wall = WALLS[room.wall];
  const touch = useMemo(() => matchMedia('(pointer: coarse)').matches, []);

  // a camisa aberta fica no endereço: o botão de voltar fecha, e dá pra mandar o link
  const wanted = params.get('camisa');
  const index = items.findIndex((i) => i.shirt.id === wanted);
  const opened = index < 0 ? null : index;
  const [stop, setStop] = useState<Stop>(() => {
    const last = leftAt.get(room.id) ?? 'entrance';
    return opened ?? (typeof last === 'number' && last >= items.length ? 'entrance' : last);
  });
  const show = (i: number) => setParams({ camisa: items[i].shirt.id }, { state: { inside: true } });
  function close() {
    if ((location.state as { inside?: boolean } | null)?.inside) navigate(-1);
    else setParams({}, { replace: true });
    stageRef.current?.focus({ preventScroll: true });
  }

  const latest = { show, leave: () => next && navigate(`/salas/${next.id}`) };
  const actions = useRef(latest);
  actions.current = latest;

  // só remonta o salão se as camisas ou o prédio mudarem de verdade
  const key = [room.id, room.wall, room.name, next?.id, next?.name, next?.wall, ...items.map((i) => `${i.shirt.id}${i.shirt.model3d}${i.shirt.name}${i.cup && i.cups[0]?.name}`)].join('|');
  const place = useRef(stop);
  useEffect(() => {
    if (flat) return;
    let gone = false;
    let made: Museum | null = null;
    // os letreiros são desenhados com a letra do site, que precisa já ter chegado
    const font = Promise.race([document.fonts.load('750 80px "Archivo Variable"'), new Promise((r) => setTimeout(r, 1500))]).catch(() => {});
    void font.then(() => {
      if (gone) return;
      try {
        made = createMuseum(
          paneRef.current!,
          {
            shirts: items.map((i) => i.shirt),
            cups: items.map((i) => (i.cup && i.cups[0] ? { ...i.cups[0], year: i.shirt.year } : null)),
            title: room.name,
            wall: wall.color,
            dark: wall.dark,
            door: next && { over: t('rooms.next'), name: next.name, wall: WALLS[next.wall].color },
            start: place.current,
            still: matchMedia('(prefers-reduced-motion: reduce)').matches,
          },
          {
            onStop: setStop,
            onOpen: (i) => actions.current.show(i),
            onDoor: () => {
              leftAt.delete(room.id);
              actions.current.leave();
            },
          }
        );
      } catch {
        return setFlat(true);
      }
      museum.current = made;
      cover();
      made.open(openedRef.current);
    });
    return () => {
      gone = true;
      museum.current = null;
      made?.dispose();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, flat]);

  const openedRef = useRef(opened);
  useEffect(() => {
    openedRef.current = opened;
    museum.current?.open(opened);
  }, [opened]);
  useEffect(() => {
    place.current = stop;
    leftAt.set(room.id, stop);
  }, [room.id, stop]);
  useEffect(() => {
    if (next) void queryClient.prefetchQuery({ ...roomQuery(next.id), staleTime: 60_000 });
  }, [next, queryClient]);

  /** Conta pro salão que pedaço da tela a legenda ou o painel cobre. */
  function cover() {
    const [box, stage] = [coverRef.current, stageRef.current];
    if (!stage || !museum.current) return;
    if (!box) return museum.current.inset(0, 0);
    const [a, b] = [box.getBoundingClientRect(), stage.getBoundingClientRect()];
    if (matchMedia(NARROW).matches) museum.current.inset(0, box.offsetHeight + (b.bottom - a.bottom > 1 && opened === null ? 74 : 0));
    else museum.current.inset(box.offsetWidth + (opened === null ? b.right - a.right : 0), 0);
  }
  const card = opened === null && (stop === 'entrance' || typeof stop === 'number');
  const coverKey = opened !== null ? `p${opened}` : card ? `c${stop}` : '';
  useEffect(() => {
    cover();
    const box = coverRef.current;
    if (!box) return;
    const watch = new ResizeObserver(cover);
    watch.observe(box);
    watch.observe(stageRef.current!);
    return () => watch.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [coverKey]);

  // ——— o passeio: entrada, camisas na ordem, porta
  const last = useRef(typeof stop === 'number' ? stop : -1);
  if (typeof stop === 'number') last.current = stop;
  else if (stop === 'entrance') last.current = -1;
  function walk(by: 1 | -1) {
    const to = stop === null && last.current >= 0 && by < 0 ? last.current : last.current + by;
    if (to >= items.length) enter();
    else if (flat) setStop(to < 0 ? 'entrance' : to);
    else museum.current?.go(to < 0 ? 'entrance' : to);
  }
  function enter() {
    if (!next) return museum.current?.go('entrance');
    if (flat) return navigate(`/salas/${next.id}`);
    setLeaving(true);
    museum.current?.go('door');
  }
  const atEnd = last.current === items.length - 1;

  return (
    <Stage
      ref={stageRef}
      tabIndex={0}
      role="region"
      aria-label={room.name}
      style={{ background: wall.color }}
      onKeyDown={(e) => {
        if (e.key === 'Escape' && opened !== null && e.target === e.currentTarget) return close();
        if (e.target !== e.currentTarget || opened !== null) return;
        if (e.key === 'Enter' && typeof stop === 'number') show(stop);
        if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
        e.preventDefault();
        walk(e.key === 'ArrowRight' ? 1 : -1);
      }}
    >
      {flat ? (
        <Flat>
          {items.map(({ shirt }, i) => (
            <button key={shirt.id} onClick={() => show(i)}>
              {shirt.thumb && <img src={mediaUrl(shirt.thumb)} alt="" loading="lazy" />}
              {shirt.name}
            </button>
          ))}
        </Flat>
      ) : (
        <Layer ref={paneRef} aria-hidden />
      )}
      {opened === null && children}
      {card && (
        <Card ref={coverRef} key={String(stop)} aria-live="polite">
          {typeof stop === 'number' ? (
            <Caption item={items[stop]} onOpen={() => show(stop)} />
          ) : (
            <>
              <h1>{room.name}</h1>
              {room.text && <p>{room.text}</p>}
              {items.length ? (
                <>
                  <Button $variant="solid" onClick={() => walk(1)}>
                    {t('rooms.begin')}
                  </Button>
                  {!flat && <p className="facts">{t(touch ? 'rooms.howTouch' : 'rooms.howMouse')}</p>}
                </>
              ) : (
                <p>{t('rooms.bare')}</p>
              )}
            </>
          )}
        </Card>
      )}
      {opened === null && (items.length > 0 || next) && (
        <Walk>
          <IconButton aria-label={t(last.current === 0 ? 'rooms.toEntrance' : 'rooms.walkBack')} disabled={stop === 'entrance'} onClick={() => walk(-1)}>
            <ArrowLeftIcon size={20} />
          </IconButton>
          <span>{last.current < 0 ? t('rooms.entrance') : t('rooms.position', { n: last.current + 1, total: items.length })}</span>
          <IconButton aria-label={t(!atEnd ? 'rooms.walkOn' : next ? 'rooms.next' : 'rooms.toEntrance')} onClick={() => walk(1)} style={{ transform: 'scaleX(-1)' }}>
            <ArrowLeftIcon size={20} />
          </IconButton>
        </Walk>
      )}
      {opened !== null && (
        <>
          {!flat && (
            <Turn onClick={() => museum.current?.turn()}>
              <TurnIcon size={20} />
              {t('story.turn')}
            </Turn>
          )}
          <Side ref={coverRef} key={items[opened].shirt.id}>
            <StoryPanel room={room.id} wall={room.wall} item={items[opened]} isMine={room.isMine} onClose={close} />
          </Side>
        </>
      )}
      <Shade data-on={leaving} />
    </Stage>
  );
}
