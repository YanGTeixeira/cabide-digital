import { lazy, Suspense, useEffect, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import styled from 'styled-components';
import type { RoomItem, Wall } from '@/types';
import { useT } from '@/contexts/LocaleContext';
import { useSaveStory } from '@/hooks/rooms';
import { useShirt } from '@/hooks/shirts';
import { Button, IconButton } from '@/components/ui';
import { CloseIcon, EditIcon } from '@/components/icons';
import { ShirtRecord } from '@/components/ShirtRecord';
import { StoryEditor } from '@/components/StoryEditor';
import { StoryMedia } from '@/components/StoryMedia';

const ShirtPoster = lazy(() => import('@/components/ShirtPoster'));

const Sheet = styled.section`
  display: grid;
  align-content: start;
  gap: 20px;
  padding: 0 24px 32px;

  h3 {
    margin: 0;
    font-size: var(--text-lg);
  }
  .plaque {
    font-size: var(--text-lg);
    line-height: 1.45;
  }
  .story,
  .plaque {
    margin: 0;
    max-width: 65ch;
    overflow-wrap: anywhere;
    white-space: pre-line;
  }
  .quiet {
    margin: 0;
    color: var(--ink-2);
  }
  a u:hover {
    text-decoration-thickness: 2px;
  }
`;
const Head = styled.header`
  position: sticky;
  top: 0;
  z-index: 1;
  display: flex;
  align-items: start;
  gap: 4px;
  margin: 0 -24px;
  padding: 18px 14px 12px 24px;
  background: var(--surface);

  > div {
    margin-right: auto;
    min-width: 0;
  }
  h2 {
    overflow-wrap: anywhere;
    &:focus {
      outline: none;
    }
  }
`;

/** O que se lê ao chegar perto de uma camisa da sala. */
export function StoryPanel({ room, wall, item, isMine, onClose }: { room: string; wall: Wall; item: RoomItem; isMine: boolean; onClose: () => void }) {
  const { t } = useT();
  const { shirt, text, story, media } = item;
  const data = useShirt(shirt.id).data;
  const details = data?.shirt;
  const save = useSaveStory(room, shirt.id);
  const [poster, setPoster] = useState(false);
  const [editing, setEditing] = useState(false);
  const titleRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => titleRef.current?.focus({ preventScroll: true }), [shirt.id, editing]);

  const sections: ReactNode[] = [];
  if (details?.details)
    sections.push(
      <div key="about" style={{ display: 'grid', gap: 6 }}>
        <h3>{t('story.about')}</h3>
        <p className="story">{details.details}</p>
      </div>
    );
  if (details) sections.push(<ShirtRecord key="record" shirt={details} />);

  return (
    <Sheet
      aria-labelledby="story-title"
      onKeyDown={(e) => {
        if (e.key === 'Escape' && !editing) onClose();
      }}
    >
      <Head>
        <div>
          <h2 id="story-title" ref={titleRef} tabIndex={-1}>
            {shirt.name}
          </h2>
          <p className="quiet">{[shirt.team, shirt.year, shirt.player && [shirt.player, shirt.number].filter(Boolean).join(', ')].filter(Boolean).join(', ')}</p>
        </div>
        {!editing && (
          <>
            {isMine && (
              <IconButton aria-label={t('story.edit')} title={t('story.edit')} onClick={() => setEditing(true)}>
                <EditIcon />
              </IconButton>
            )}
            <IconButton aria-label={t('common.close')} onClick={onClose}>
              <CloseIcon />
            </IconButton>
          </>
        )}
      </Head>
      {editing ? (
        <StoryEditor initial={item} save={save} about="story" onDone={() => setEditing(false)} />
      ) : (
        <>
          {text && <p className="plaque">{text}</p>}
          {story && <p className="story">{story}</p>}
          {media.length > 0 && <StoryMedia media={media} />}
          {isMine && !story && !media.length && (
            <div style={{ display: 'grid', justifyItems: 'start', gap: 12 }}>
              <p className="quiet">{t('story.blank')}</p>
              <Button $variant="solid" onClick={() => setEditing(true)}>
                {t('story.add')}
              </Button>
            </div>
          )}
          {sections}
          {data && (isMine || data.shirt.shareable) && (
            <Button style={{ justifySelf: 'start' }} onClick={() => setPoster(true)}>
              {t('poster.open')}
            </Button>
          )}
          {poster && data && (
            <Suspense fallback={null}>
              <ShirtPoster shirt={data.shirt} owner={data.owner} wall={wall} onClose={() => setPoster(false)} />
            </Suspense>
          )}
          <Link to={`/camisas/${shirt.id}`} state={{ view: shirt.model3d ? '3d' : null }}>
            <u>{t('story.full')}</u>
          </Link>
        </>
      )}
    </Sheet>
  );
}
