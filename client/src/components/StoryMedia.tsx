import { useEffect, useRef, useState } from 'react';
import styled from 'styled-components';
import type { RoomMedia } from '@/types';
import { mediaUrl } from '@/utils/api';
import { playerOf, siteOf } from '@/utils/media';
import { useT } from '@/contexts/LocaleContext';
import { IconButton } from '@/components/ui';
import { ArrowLeftIcon, CloseIcon, LinkIcon, PlayIcon } from '@/components/icons';

const Wall = styled.div`
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  align-items: start;
  gap: 16px 12px;

  figure {
    margin: 0;
  }
  .wide {
    grid-column: 1 / -1;
  }
  figcaption {
    margin-top: 6px;
    color: var(--ink-2);
    font-size: var(--text-sm);
    line-height: 1.4;
    overflow-wrap: anywhere;
  }
`;
const Photo = styled.button`
  display: block;
  width: 100%;
  padding: 0;
  border: 0;
  background: none;
  cursor: zoom-in;

  img {
    display: block;
    width: 100%;
    max-height: 420px;
    object-fit: cover;
    border-radius: var(--radius-photo);
    background: var(--surface-2);
  }
`;
const Screen = styled.div<{ $tall: boolean }>`
  position: relative;
  aspect-ratio: ${({ $tall }) => ($tall ? '9 / 16' : '16 / 9')};
  max-height: 640px;
  overflow: hidden;
  border-radius: var(--radius-photo);
  background: #0c1115;

  iframe,
  video {
    width: 100%;
    height: 100%;
    border: 0;
  }
`;
const Poster = styled.button`
  position: relative;
  display: grid;
  place-content: center;
  justify-items: center;
  gap: 8px;
  width: 100%;
  aspect-ratio: 16 / 9;
  padding: 0;
  overflow: hidden;
  border: 0;
  border-radius: var(--radius-photo);
  background: #1a2229;
  color: #fff;
  font-weight: 600;

  img {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    object-fit: cover;
  }
  span {
    position: relative;
    display: grid;
    place-items: center;
    width: 58px;
    height: 58px;
    border-radius: 50%;
    background: var(--accent);
    color: var(--on-accent);
  }
  svg {
    fill: currentColor;
  }
  &:hover span {
    background: var(--accent-hover);
  }
`;
const Outside = styled.a`
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 12px 14px;
  border-radius: var(--radius);
  background: var(--surface-2);
  overflow-wrap: anywhere;

  b {
    display: block;
    font-weight: 650;
  }
  small {
    color: var(--ink-2);
    font-size: var(--text-sm);
  }
  &:hover b {
    text-decoration: underline;
  }
`;
const Box = styled.dialog`
  width: 100vw;
  max-width: none;
  height: 100dvh;
  max-height: none;
  padding: 0;
  border: 0;
  background: rgba(6, 9, 12, 0.94);
  color: #f3efe6;

  figure {
    display: grid;
    grid-template-rows: minmax(0, 1fr) auto;
    height: 100%;
    margin: 0;
  }
  img {
    width: 100%;
    height: 100%;
    object-fit: contain;
  }
  figcaption {
    padding: 12px 20px 20px;
    text-align: center;
    overflow-wrap: anywhere;
  }
  button {
    position: absolute;
    background: rgba(248, 246, 241, 0.94);
    color: #1c2329;
  }
`;

function Video({ item }: { item: RoomMedia }) {
  const { t } = useT();
  const [on, setOn] = useState(false);
  const player = playerOf(item.url)!;
  const name = item.caption || player.site;
  return (
    <figure className="wide">
      {on ? (
        <Screen $tall={player.tall}>
          {player.file ? (
            <video src={player.embed} controls autoPlay playsInline />
          ) : (
            <iframe src={player.embed} title={name} allow="autoplay; encrypted-media; fullscreen; picture-in-picture" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" />
          )}
        </Screen>
      ) : (
        // nada é pedido ao site de fora além da capa, até a pessoa querer ver
        <Poster onClick={() => setOn(true)} aria-label={t('story.play', { name })}>
          {player.thumb && <img src={player.thumb} alt="" loading="lazy" referrerPolicy="no-referrer" />}
          <span>
            <PlayIcon size={26} />
          </span>
          {!player.thumb && t('story.playOn', { site: player.site })}
        </Poster>
      )}
      {item.caption && <figcaption>{item.caption}</figcaption>}
    </figure>
  );
}

export function Lightbox({ photos, start, onClose }: { photos: RoomMedia[]; start: number; onClose: () => void }) {
  const { t } = useT();
  const ref = useRef<HTMLDialogElement>(null);
  const [at, setAt] = useState(start);
  useEffect(() => ref.current?.showModal(), []);
  const go = (by: number) => setAt((n) => (n + by + photos.length) % photos.length);
  const photo = photos[at];
  return (
    <Box
      ref={ref}
      onClose={onClose}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === 'ArrowRight') go(1);
        if (e.key === 'ArrowLeft') go(-1);
      }}
    >
      <figure>
        <img src={mediaUrl(photo.url)} alt={photo.caption} />
        <figcaption aria-live="polite">{photo.caption}</figcaption>
      </figure>
      <IconButton autoFocus aria-label={t('common.close')} onClick={() => ref.current?.close()} style={{ top: 14, right: 14 }}>
        <CloseIcon />
      </IconButton>
      {photos.length > 1 && (
        <>
          <IconButton aria-label={t('story.prev')} onClick={() => go(-1)} style={{ top: '46%', left: 14 }}>
            <ArrowLeftIcon />
          </IconButton>
          <IconButton aria-label={t('story.next')} onClick={() => go(1)} style={{ top: '46%', right: 14, transform: 'scaleX(-1)' }}>
            <ArrowLeftIcon />
          </IconButton>
        </>
      )}
    </Box>
  );
}

/** Fotos lado a lado; vídeos e links na largura toda. */
export function StoryMedia({ media }: { media: RoomMedia[] }) {
  const { t } = useT();
  const [zoom, setZoom] = useState<number | null>(null);
  const photos = media.filter((m) => m.kind === 'photo');
  let run = 0; // fotos seguidas; a primeira de um grupo ímpar ocupa a linha toda
  return (
    <Wall>
      {media.map((item, i) => {
        if (item.kind === 'photo') {
          if (media[i - 1]?.kind !== 'photo') run = media.slice(i).findIndex((m) => m.kind !== 'photo');
          const count = run < 0 ? media.length - i : run;
          const wide = media[i - 1]?.kind !== 'photo' && count % 2 === 1;
          return (
            <figure key={item.url} className={wide ? 'wide' : undefined}>
              <Photo onClick={() => setZoom(photos.indexOf(item))} aria-label={`${t('story.openPhoto')}: ${item.caption}`}>
                <img src={mediaUrl(wide ? item.url : item.thumb!)} alt={item.caption} loading="lazy" />
              </Photo>
              {item.caption && <figcaption>{item.caption}</figcaption>}
            </figure>
          );
        }
        if (playerOf(item.url)) return <Video key={item.url} item={item} />;
        return (
          <Outside key={item.url} className="wide" href={item.url} target="_blank" rel="noreferrer">
            <LinkIcon size={20} />
            <span>
              <b>{item.caption || siteOf(item.url)}</b>
              {item.caption && <small>{siteOf(item.url)}</small>}
            </span>
          </Outside>
        );
      })}
      {zoom !== null && <Lightbox photos={photos} start={zoom} onClose={() => setZoom(null)} />}
    </Wall>
  );
}
