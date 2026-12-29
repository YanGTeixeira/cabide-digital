import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import styled from 'styled-components';
import type { Room, RoomItem } from '@/types';
import { mediaUrl } from '@/utils/api';
import { WALLS } from '@/utils/rooms';
import { createGallery } from '@/three/gallery';
import { useT } from '@/contexts/LocaleContext';
import { IconButton } from '@/components/ui';
import { ArrowLeftIcon, LockIcon } from '@/components/icons';

const Stage = styled.div`
  position: relative;
  height: 100%;
  overflow: hidden;
`;
const Layer = styled.div`
  position: absolute;
  inset: 0;

  canvas {
    display: block;
  }
`;
const Scroller = styled.div`
  --floor: 84;
  position: absolute;
  inset: 0;
  display: flex;
  overflow: auto hidden;
  scroll-snap-type: x proximity;
  overscroll-behavior-x: contain;
  scrollbar-width: none;
  cursor: grab;

  &[data-dragging] {
    cursor: grabbing;
    scroll-snap-type: none;
    user-select: none;
  }
  &:focus-visible {
    outline-offset: -4px;
  }
`;
/** Texto pintado na parede, na entrada da sala. */
const Intro = styled.header`
  flex: none;
  align-self: center;
  /* respiro por dentro: a sala abre encostada na ponta da parede */
  box-sizing: content-box;
  width: min(440px, 84vw);
  max-height: 74%;
  margin-bottom: 60px;
  padding: 0 40px 0 max(24px, calc(50vw - 620px));
  scroll-snap-align: start;
  overflow-y: auto;

  h1 {
    overflow-wrap: anywhere;
    font-size: clamp(2rem, 1.2rem + 3vw, 3.4rem);
  }
  p {
    max-width: 46ch;
    margin-top: 16px;
    overflow-wrap: anywhere;
    white-space: pre-line;
  }
  @media (max-width: 720px) {
    padding: 0 8px 0 20px;
  }
`;
const Slot = styled.article`
  display: flex;
  flex: none;
  gap: 14px;
  height: 100%;
  padding: 5.5vh 26px 0;
  scroll-snap-align: center;

  @media (max-width: 720px) {
    flex-direction: column;
    align-items: center;
    gap: 6px;
    width: 86vw;
    padding: 58px 0 0;
  }
`;
const Frame = styled(Link)`
  flex: none;
  display: grid;
  place-items: center;
  height: calc(100% - 110px);
  aspect-ratio: 0.76;
  -webkit-user-drag: none;

  img {
    width: 72%;
    border: 10px solid #fff;
    box-shadow: 0 10px 18px rgba(0, 0, 0, 0.4);
    -webkit-user-drag: none;
  }
  @media (max-width: 720px) {
    height: min(58%, 100vw);
  }
`;
const Plaque = styled.div`
  align-self: flex-end;
  width: 200px;
  max-height: calc(100% - 150px);
  margin-bottom: 128px;
  padding: 12px 14px;
  overflow-y: auto;
  border-radius: 2px;
  /* cartão de museu: é claro também no tema escuro. Quase opaco de propósito:
     com texto que rola e fundo 100% opaco, o Chromium deixa de desenhar um
     pedaço da parede por cima da camisa */
  background: rgba(248, 246, 241, 0.99);
  color: #1c2329;
  box-shadow: 0 2px 5px rgba(0, 0, 0, 0.35);
  font-size: var(--text-sm);
  line-height: 1.45;

  h2 {
    font-size: var(--text-md);
  }
  p {
    overflow-wrap: anywhere;
    white-space: pre-line;
  }
  .facts {
    color: #4a5560;
  }
  .story {
    margin-top: 8px;
  }
  @media (max-width: 720px) {
    align-self: auto;
    width: 88%;
    max-height: calc(42% - 76px);
    margin: 0;
  }
`;
const Door = styled(Link)`
  flex: none;
  align-self: flex-end;
  display: grid;
  place-content: center;
  justify-items: center;
  gap: 10px;
  width: min(260px, 60vw);
  height: 66%;
  margin: 0 max(40px, 12vw) 84px 40px;
  padding: 20px;
  border: 10px solid rgba(0, 0, 0, 0.28);
  border-bottom: 0;
  background: linear-gradient(#0d1114, #232a30);
  color: #f3efe6;
  text-align: center;
  scroll-snap-align: end;
  overflow-wrap: anywhere;

  b {
    font-size: var(--text-lg);
  }
`;
const Walk = styled.div`
  position: absolute;
  right: 0;
  bottom: 16px;
  left: 0;
  display: flex;
  justify-content: center;
  gap: 8px;
  pointer-events: none;

  button {
    background: rgba(248, 246, 241, 0.94);
    color: #1c2329;
    pointer-events: auto;
    &:hover {
      background: #fff;
      color: #1c2329;
    }
  }
`;

// de volta da camisa, a pessoa continua de onde estava na parede
const leftAt = new Map<string, number>();

function Hanging({ item: { shirt, text }, frameRef }: { item: RoomItem; frameRef?: (el: HTMLElement | null) => void }) {
  const { t } = useT();
  const facts = [
    [shirt.team, shirt.year].filter(Boolean).join(', '),
    shirt.player && t('rooms.player', { name: [shirt.player, shirt.number].filter(Boolean).join(', ') }),
    shirt.signers.length > 0 && t('rooms.signedBy', { names: shirt.signers.join(', ') }),
  ].filter(Boolean);
  return (
    <Slot>
      <Frame ref={frameRef} to={`/camisas/${shirt.id}`} state={{ view: frameRef ? '3d' : null }} aria-label={shirt.name} draggable={false}>
        {!frameRef && shirt.thumb && <img src={mediaUrl(shirt.thumb)} alt="" draggable={false} />}
      </Frame>
      <Plaque>
        <h2>{shirt.name}</h2>
        {facts.map((fact, i) => (
          <p key={i} className="facts">
            {fact}
          </p>
        ))}
        {text && <p className="story">{text}</p>}
        {shirt.isMine && shirt.visibility !== 'public' && (
          <p className="facts story">
            <LockIcon size={13} /> {t(`rooms.only.${shirt.visibility}`)}
          </p>
        )}
      </Plaque>
    </Slot>
  );
}

export default function Gallery({ room, next, children }: { room: Room; next: { id: string; name: string } | null; children?: ReactNode }) {
  const { t } = useT();
  const paneRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const frames = useRef(new Map<string, HTMLElement>());
  const [flat, setFlat] = useState(false); // sem WebGL: fotos na parede
  const wall = WALLS[room.wall];

  // só remonta a cena se as camisas mudarem de verdade, não a cada atualização
  const key = room.id + room.wall + room.items.map((i) => `${i.shirt.id}${i.shirt.model3d}`).join();
  useEffect(() => {
    const scroller = scrollRef.current!;
    scroller.scrollLeft = leftAt.get(room.id) ?? 0;
    const remember = () => leftAt.set(room.id, scroller.scrollLeft);
    scroller.addEventListener('scroll', remember, { passive: true });
    let close = () => {};
    const hung = room.items.flatMap(({ shirt }) => (shirt.model3d ? [{ shirt, frame: frames.current.get(shirt.id)! }] : []));
    try {
      if (!flat) close = createGallery(paneRef.current!, scroller, hung, { wall: wall.color, glow: wall.dark ? 0.3 : 0.1, still: matchMedia('(prefers-reduced-motion: reduce)').matches });
    } catch {
      setFlat(true);
    }
    return () => {
      scroller.removeEventListener('scroll', remember);
      close();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, flat]);

  // com o mouse, dá pra puxar a parede; no toque o navegador já faz isso
  const drag = useRef<{ x: number; from: number; moved: boolean } | null>(null);
  const onDown = (e: PointerEvent) => {
    if (e.pointerType === 'mouse' && !e.button) drag.current = { x: e.clientX, from: scrollRef.current!.scrollLeft, moved: false };
  };
  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d || (!d.moved && Math.abs(e.clientX - d.x) < 6)) return;
    if (!d.moved) {
      d.moved = true;
      e.currentTarget.setPointerCapture(e.pointerId);
      e.currentTarget.dataset.dragging = '';
    }
    e.currentTarget.scrollLeft = d.from - (e.clientX - d.x);
  };
  const onUp = () => {
    delete scrollRef.current!.dataset.dragging;
    // o clique que vem logo depois de puxar não deve abrir a camisa
    if (drag.current?.moved) addEventListener('click', swallow, { capture: true, once: true });
    setTimeout(() => removeEventListener('click', swallow, { capture: true }), 0);
    drag.current = null;
  };

  /** Para na camisa anterior ou na próxima. */
  function walk(by: 1 | -1) {
    const scroller = scrollRef.current!;
    const middle = scroller.scrollLeft + scroller.clientWidth / 2;
    const stops = [...scroller.children].map((el) => (el as HTMLElement).offsetLeft + (el as HTMLElement).offsetWidth / 2);
    const stop = by > 0 ? stops.find((x) => x > middle + 24) : stops.reverse().find((x) => x < middle - 24);
    scroller.scrollTo({ left: (stop ?? (by > 0 ? scroller.scrollWidth : 0)) - scroller.clientWidth / 2, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }

  return (
    <Stage style={{ background: wall.color }}>
      <Layer ref={paneRef} aria-hidden />
      <Scroller
        ref={scrollRef}
        tabIndex={0}
        role="region"
        aria-label={room.name}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
        onKeyDown={(e) => {
          if (e.target !== e.currentTarget || (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft')) return;
          e.preventDefault();
          walk(e.key === 'ArrowRight' ? 1 : -1);
        }}
      >
        <Intro style={{ color: wall.dark ? '#f6f1e7' : '#1c2329' }}>
          <h1>{room.name}</h1>
          {room.text && <p>{room.text}</p>}
          {!room.items.length && <p>{t('rooms.bare')}</p>}
        </Intro>
        {room.items.map((item) => (
          <Hanging
            key={item.shirt.id}
            item={item}
            frameRef={
              item.shirt.model3d && !flat
                ? (el) => {
                    if (el) frames.current.set(item.shirt.id, el);
                    else frames.current.delete(item.shirt.id);
                  }
                : undefined
            }
          />
        ))}
        {next && (
          <Door to={`/salas/${next.id}`}>
            {t('rooms.next')}
            <b>{next.name}</b>
          </Door>
        )}
      </Scroller>
      {room.items.length > 0 && (
        <Walk>
          <IconButton aria-label={t('rooms.walkBack')} onClick={() => walk(-1)}>
            <ArrowLeftIcon size={20} />
          </IconButton>
          <IconButton aria-label={t('rooms.walkOn')} onClick={() => walk(1)} style={{ transform: 'scaleX(-1)' }}>
            <ArrowLeftIcon size={20} />
          </IconButton>
        </Walk>
      )}
      {children}
    </Stage>
  );
}

function swallow(e: Event) {
  e.preventDefault();
  e.stopPropagation();
}
