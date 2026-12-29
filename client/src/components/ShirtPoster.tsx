import { useEffect, useMemo, useRef, useState } from 'react';
import styled from 'styled-components';
import type { Person, Shirt, Wall } from '@/types';
import { formatPartialDate, slug } from '@/utils/format';
import { cardLayer, composePoster, createPhotoScene, drawShot, posterFonts, textLayer, type Film, type Scene } from '@/utils/poster';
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
const Controls = styled.div`
  display: grid;
  gap: 18px;
`;
const Options = styled.fieldset`
  display: grid;
  gap: 18px;
  min-width: 0;
  margin: 0;
  padding: 0;
  border: 0;

  &:disabled {
    opacity: 0.55;
  }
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
const Status = styled.div`
  display: grid;
  gap: 6px;

  progress {
    width: 100%;
    height: 8px;
    accent-color: var(--accent);
  }
  p {
    color: var(--ink-2);
  }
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
  const { t, locale } = useT();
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
  const signed = useMemo(() => shirt.autographs.filter((a) => a.ink && a.spot), [shirt.autographs]);
  const [kind, setKind] = useState<'image' | 'video'>('image');
  const [signer, setSigner] = useState(signed.length ? 0 : -1); // qual assinatura aparece no vídeo
  const [film, setFilm] = useState<Film | null>(null);
  const [playing, setPlaying] = useState(() => !matchMedia('(prefers-reduced-motion: reduce)').matches);
  const [able, setAble] = useState<boolean | null>(null); // o navegador grava MP4?
  const [progress, setProgress] = useState<number | null>(null);
  const [clip, setClip] = useState<File | null>(null);
  const clock = useRef(0);
  const recording = useRef<AbortController | null>(null);
  const video = kind === 'video';
  const autograph = signed[signer] ?? null;
  const canShare = useMemo(() => !!navigator.canShare?.({ files: [video ? new File([''], 'a.mp4', { type: 'video/mp4' }) : new File([''], 'a.jpg', { type: 'image/jpeg' })] }), [video]);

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
    // campo a campo: liberar o botão pros visitantes não pode descartar um vídeo já gravado
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [shirt.name, shirt.team, shirt.year, shirt.player, shirt.number, shirt.signers, phrase, museum, t]
  );
  useEffect(() => {
    if (scene && !video) composePoster(canvasRef.current!, scene, wall, side, text);
  }, [scene, video, wall, side, text]);

  // ——— vídeo
  const layers = useMemo(() => {
    if (!scene || !video) return null;
    const detail = autograph && [autograph.date && formatPartialDate(autograph.date, locale), autograph.place].filter(Boolean).join(', ');
    return { text: textLayer(wall, text), card: autograph && cardLayer(t('rooms.signedBy', { names: autograph.signer }), detail || '') };
  }, [scene, video, wall, text, autograph, locale, t]);
  useEffect(() => setClip(null), [layers, side]); // mudou alguma coisa: o vídeo gravado não vale mais
  useEffect(() => {
    if (!scene?.film || !video) return;
    let live = true;
    scene.film(wall, side, autograph).then(
      (made) => {
        if (!live || !made) return;
        clock.current = 0;
        setFilm(made);
      },
      () => live && notify(t('poster.failed'))
    );
    return () => {
      live = false;
      setFilm(null);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scene, video, wall, side, autograph]);
  useEffect(() => {
    if (video && able === null) void import('@/utils/record').then((m) => m.canRecord()).then(setAble, () => setAble(false));
  }, [video, able]);
  useEffect(() => () => recording.current?.abort(), []);

  const busy = progress !== null;
  const shoot = (at: number) => drawShot(canvasRef.current!, scene!.canvas!, film!.show(at), layers!);
  useEffect(() => {
    if (!film || !layers || !scene || busy) return;
    scene.draft?.(true);
    let frame = 0;
    let previous = 0;
    const tick = (now: number) => {
      if (previous && playing) clock.current += Math.min(0.1, (now - previous) / 1000);
      previous = now;
      if (clock.current > film.duration + 0.6) clock.current = 0;
      shoot(clock.current);
      if (playing) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [film, layers, playing, busy]);

  async function makeClip() {
    const control = new AbortController();
    recording.current = control;
    setClip(null);
    setProgress(0);
    try {
      const { record } = await import('@/utils/record');
      scene!.draft?.(false);
      const blob = await record(canvasRef.current!, film!.duration, shoot, setProgress, control.signal);
      setClip(new File([blob], `${slug(shirt.name) || 'camisa'}.mp4`, { type: 'video/mp4' }));
    } catch {
      if (!control.signal.aborted) notify(t('poster.recordFailed'));
    }
    clock.current = 0;
    recording.current = null;
    setProgress(null);
  }

  const picture = () =>
    new Promise<File>((resolve, reject) =>
      canvasRef.current!.toBlob((blob) => (blob ? resolve(new File([blob], `${slug(shirt.name) || 'camisa'}.jpg`, { type: 'image/jpeg' })) : reject(new Error('jpg'))), 'image/jpeg', 0.93)
    );
  const file = async () => (video ? clip! : picture());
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
        <Controls>
          <Options disabled={busy}>
            {scene?.film && (
              <fieldset>
                <legend>{t('poster.format')}</legend>
                <Row>
                  {(['image', 'video'] as const).map((k) => (
                    <FilterButton key={k} type="button" aria-pressed={kind === k} onClick={() => setKind(k)}>
                      {t(`poster.${k}`)}
                    </FilterButton>
                  ))}
                </Row>
              </fieldset>
            )}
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
            {video && signed.length > 0 && (
              <fieldset>
                <legend>{t('poster.autograph')}</legend>
                <Row>
                  {[...signed.keys(), -1].map((i) => (
                    <FilterButton key={i} type="button" aria-pressed={signer === i} onClick={() => setSigner(i)}>
                      {signed[i]?.signer ?? t('poster.noAutograph')}
                    </FilterButton>
                  ))}
                </Row>
              </fieldset>
            )}
            <Field label={t('poster.phrase')}>
              <Textarea value={phrase} maxLength={140} placeholder={t('poster.phrasePlaceholder')} onChange={(e) => setPhrase(e.target.value)} />
            </Field>
          </Options>
          {busy && (
            <Status>
              <p>{t('poster.recording', { n: Math.round(progress * 100) })}</p>
              <progress max={1} value={progress} aria-label={t('poster.record')} />
              <p>{t('poster.keepOpen')}</p>
            </Status>
          )}
          {video && able === false && <p role="alert">{t('poster.noRecord')}</p>}
          <Row>
            {busy ? (
              <Button onClick={() => recording.current?.abort()}>{t('common.cancel')}</Button>
            ) : (
              <>
                {video && !clip && able !== false && (
                  <Button $variant="solid" disabled={!film || !able} onClick={makeClip}>
                    {t('poster.record')}
                  </Button>
                )}
                {(!video || clip) && canShare && (
                  <Button $variant="solid" disabled={!scene} onClick={share}>
                    {t(video ? 'poster.shareVideo' : 'poster.share')}
                  </Button>
                )}
                {(!video || clip) && (
                  <Button $variant={canShare ? undefined : 'solid'} disabled={!scene} onClick={download}>
                    {t(video ? 'poster.downloadVideo' : 'poster.download')}
                  </Button>
                )}
                {video && (
                  <Button disabled={!film} onClick={() => setPlaying(!playing)}>
                    {t(playing ? 'poster.pause' : 'poster.play')}
                  </Button>
                )}
              </>
            )}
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
        </Controls>
      </Columns>
    </Dialog>
  );
}
