import { useEffect, useMemo, useRef, useState } from 'react';
import styled from 'styled-components';
import type { Person, Shirt, Wall } from '@/types';
import { slug } from '@/utils/format';
import { composePoster, createPhotoScene, posterFonts, type Scene } from '@/utils/poster';
import { createScene } from '@/three/poster';
import { useFeedback } from '@/contexts/FeedbackContext';
import { useT } from '@/contexts/LocaleContext';
import { usePatchShirt, useShareAll } from '@/hooks/shirts';
import { Button, Field, FilterButton, Modal, Textarea } from '@/components/ui';
import { WallPicker } from '@/components/WallPicker';

const Dialog = styled(Modal)`
  width: min(820px, calc(100vw - 24px));
  overflow-y: auto;
`;
const Columns = styled.div`
  display: grid;
  grid-template-columns: 300px minmax(0, 1fr);
  align-items: start;
  gap: 28px;

  @media (max-width: 700px) {
    grid-template-columns: minmax(0, 1fr);
    gap: 18px;
  }
`;
const Preview = styled.div`
  position: relative;
  aspect-ratio: 9 / 16;
  width: 100%;
  overflow: hidden;
  border-radius: var(--radius-photo);
  background: var(--surface-2);

  canvas {
    display: block;
    width: 100%;
  }
  p {
    position: absolute;
    inset: 0;
    display: grid;
    place-content: center;
    padding: 20px;
    text-align: center;
  }
  @media (max-width: 700px) {
    width: min(240px, 70vw);
    margin: 0 auto;
  }
`;
const Options = styled.div`
  display: grid;
  gap: 18px;

  fieldset {
    margin: 0;
    padding: 0;
    border: 0;
  }
  legend {
    margin-bottom: 6px;
    padding: 0;
    font-weight: 600;
  }
  textarea {
    min-height: 76px;
  }
`;
const Row = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
`;
const Visitors = styled.div`
  display: grid;
  justify-items: start;
  gap: 4px;
  padding-top: 16px;
  border-top: 1px solid var(--line);

  label {
    display: flex;
    align-items: center;
    gap: 10px;
    min-height: 32px;
    font-weight: 600;
    cursor: pointer;
  }
  input {
    flex-shrink: 0;
    width: 20px;
    height: 20px;
    accent-color: var(--accent);
  }
  p {
    color: var(--ink-2);
    font-size: var(--text-sm);
  }
  button {
    margin-left: -12px;
  }
`;

type Side = 'front' | 'back';

export default function ShirtPoster({ shirt, owner, wall: startWall = 'graphite', onClose }: { shirt: Shirt; owner: Person; wall?: Wall; onClose: () => void }) {
  const { t } = useT();
  const { notify, notifyError, confirm } = useFeedback();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [wall, setWall] = useState<Wall>(startWall);
  const [side, setSide] = useState<Side>('front');
  const [phrase, setPhrase] = useState('');
  const [scene, setScene] = useState<Scene | null>(null);
  const [failed, setFailed] = useState(false);
  const patch = usePatchShirt(shirt.id);
  const shareAll = useShareAll();
  const canShare = useMemo(() => !!navigator.canShare?.({ files: [new File([''], 'a.jpg', { type: 'image/jpeg' })] }), []);

  useEffect(() => dialogRef.current?.showModal(), []);

  const { id, model3d } = shirt;
  useEffect(() => {
    let live = true;
    let made: Scene | null = null;
    const make = async () => {
      const scene = await (model3d ? createScene(shirt).catch(() => createPhotoScene(shirt)) : createPhotoScene(shirt));
      if (!live) return scene.dispose();
      made = scene;
      await posterFonts();
      if (live) setScene(scene);
    };
    make().catch(() => live && setFailed(true));
    return () => {
      live = false;
      made?.dispose();
      setScene(null);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, model3d]);

  const museum = t('rooms.museumOf', { name: owner.name });
  const text = useMemo(
    () => ({
      title: shirt.name,
      facts: [
        [shirt.team, shirt.year].filter(Boolean).join(', '),
        shirt.player && t('rooms.player', { name: [shirt.player, shirt.number].filter(Boolean).join(', ') }),
        shirt.signers.length > 0 && t('rooms.signedBy', { names: shirt.signers.join(', ') }),
      ].filter((f) => !!f) as string[],
      phrase,
      museum,
    }),
    [shirt, phrase, museum, t]
  );
  useEffect(() => {
    if (scene) composePoster(canvasRef.current!, scene, wall, side, text);
  }, [scene, wall, side, text]);

  const file = () =>
    new Promise<File>((resolve, reject) =>
      canvasRef.current!.toBlob((blob) => (blob ? resolve(new File([blob], `${slug(shirt.name) || 'camisa'}.jpg`, { type: 'image/jpeg' })) : reject(new Error('jpg'))), 'image/jpeg', 0.93)
    );
  async function download() {
    try {
      const image = await file();
      const link = document.createElement('a');
      link.href = URL.createObjectURL(image);
      link.download = image.name;
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
    } catch {
      notify(t('poster.failed'));
    }
  }
  async function share() {
    try {
      await navigator.share({ files: [await file()] });
    } catch (error) {
      if ((error as Error).name !== 'AbortError') void download(); // desistir não é erro
    }
  }
  async function applyToAll() {
    const { shareable } = shirt;
    if (!(await confirm({ message: t(shareable ? 'poster.allOn' : 'poster.allOff'), confirmLabel: t('poster.apply') }))) return;
    shareAll.mutate(shareable, { onSuccess: () => notify(t('poster.allDone')), onError: notifyError });
  }

  return (
    <Dialog ref={dialogRef} onClose={onClose} onKeyDown={(e) => e.stopPropagation()} aria-labelledby="poster-title">
      <h2 id="poster-title">{t('poster.title')}</h2>
      <p>{t('poster.help')}</p>
      <Columns>
        <Preview>
          <canvas ref={canvasRef} role="img" aria-label={t('poster.alt', { name: shirt.name })} hidden={!scene} />
          {!scene && <p role="status">{t(failed ? 'poster.failed' : 'poster.making')}</p>}
        </Preview>
        <Options>
          <WallPicker value={wall} onChange={setWall} />
          {shirt.back && (
            <fieldset>
              <legend>{t('poster.side')}</legend>
              <Row>
                {(['front', 'back'] as const).map((s) => (
                  <FilterButton key={s} type="button" aria-pressed={side === s} onClick={() => setSide(s)}>
                    {t(`shirtForm.${s}`)}
                  </FilterButton>
                ))}
              </Row>
            </fieldset>
          )}
          <Field label={t('poster.phrase')}>
            <Textarea value={phrase} maxLength={140} placeholder={t('poster.phrasePlaceholder')} onChange={(e) => setPhrase(e.target.value)} />
          </Field>
          <Row>
            {canShare && (
              <Button $variant="solid" disabled={!scene} onClick={share}>
                {t('poster.share')}
              </Button>
            )}
            <Button $variant={canShare ? undefined : 'solid'} disabled={!scene} onClick={download}>
              {t('poster.download')}
            </Button>
            <Button $variant="quiet" onClick={() => dialogRef.current?.close()}>
              {t('common.close')}
            </Button>
          </Row>
          {shirt.isMine && (
            <Visitors>
              {shirt.visibility === 'public' ? (
                <>
                  <label>
                    <input type="checkbox" checked={shirt.shareable} disabled={patch.isPending} onChange={(e) => patch.mutate({ shareable: e.target.checked })} />
                    {t('poster.visitors')}
                  </label>
                  <p>{t('poster.visitorsHint')}</p>
                  <Button $variant="quiet" disabled={patch.isPending || shareAll.isPending} onClick={applyToAll}>
                    {t('poster.all')}
                  </Button>
                </>
              ) : (
                <p>{t('poster.onlyPublic')}</p>
              )}
            </Visitors>
          )}
        </Options>
      </Columns>
    </Dialog>
  );
}
