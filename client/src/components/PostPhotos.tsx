import { useState } from 'react';
import styled from 'styled-components';
import type { Post } from '@/types';
import { mediaUrl } from '@/utils/api';
import { useT } from '@/contexts/LocaleContext';
import { Lightbox } from '@/components/StoryMedia';

/** Uma foto aparece inteira; várias dividem um quadro. Três: a primeira ocupa a altura toda. */
const Grid = styled.div<{ $count: number }>`
  display: grid;
  grid-template-columns: ${({ $count }) => ($count > 1 ? '1fr 1fr' : '1fr')};
  gap: 3px;
  margin-top: 12px;
  ${({ $count }) => $count > 1 && 'aspect-ratio: 4 / 3;'}

  button {
    min-width: 0;
    min-height: 0;
    padding: 0;
    overflow: hidden;
    border: 0;
    background: var(--surface-2);
    cursor: zoom-in;
  }
  button:focus-visible {
    outline-offset: -3px;
  }
  button:first-child {
    ${({ $count }) => $count === 3 && 'grid-row: span 2;'}
  }
  img {
    width: 100%;
    height: 100%;
    ${({ $count }) => ($count > 1 ? 'object-fit: cover;' : 'max-height: 640px; object-fit: contain;')}
  }
`;

export function PostPhotos({ photos }: { photos: Post['photos'] }) {
  const { t } = useT();
  const [zoom, setZoom] = useState<number | null>(null);
  if (!photos.length) return null;
  return (
    <>
      <Grid $count={photos.length}>
        {photos.map((p, i) => (
          <button key={p.url} type="button" onClick={() => setZoom(i)} aria-label={t('post.photo', { n: i + 1 })}>
            <img src={mediaUrl(p.url)} alt="" loading="lazy" decoding="async" />
          </button>
        ))}
      </Grid>
      {zoom !== null && <Lightbox photos={photos.map((p) => ({ kind: 'photo', caption: '', ...p }))} start={zoom} onClose={() => setZoom(null)} />}
    </>
  );
}
