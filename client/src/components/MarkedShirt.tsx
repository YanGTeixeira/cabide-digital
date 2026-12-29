import { useEffect, useMemo, useState, type ReactNode } from 'react';
import styled from 'styled-components';
import type { PointKind, Shirt, ShirtPoint, Spot } from '@/types';
import type { ShirtShape } from '@/three/buildShirt';
import { mediaUrl } from '@/utils/api';
import { formatPartialDate } from '@/utils/format';
import { usePatchShirt } from '@/hooks/shirts';
import { useT } from '@/contexts/LocaleContext';
import { Button, Field, FilterButton, IconButton, Input, Select, Textarea } from '@/components/ui';
import { ArrowLeftIcon, CloseIcon } from '@/components/icons';
import { PhotoInput } from '@/components/PhotoInput';
import Shirt3D, { type Mark3D } from '@/components/Shirt3D';
import { SignatureTracer } from '@/components/SignatureTracer';

const KINDS: PointKind[] = ['detail', 'patch', 'repair', 'label', 'match'];
const isPhone = '(max-width: 480px)';

export const Bar = styled.div`
  position: absolute;
  inset: 12px 12px auto;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: flex-end;
  gap: 8px;
  pointer-events: none;

  > * {
    pointer-events: auto;
  }
  p {
    margin: 0 auto;
    padding: 6px 12px;
    border-radius: var(--radius);
    background: var(--surface);
    color: var(--ink-2);
    font-size: var(--text-sm);
    text-align: center;
  }
  button {
    background: var(--surface);
  }
`;
const Card = styled.div`
  position: absolute;
  inset: auto 12px 12px;
  display: grid;
  gap: 8px;
  max-height: calc(100% - 24px);
  padding: 10px 14px;
  overflow-y: auto;
  border-radius: var(--radius-lg);
  background: var(--surface);
  box-shadow: var(--shadow);

  &[data-reading] {
    max-height: 46%;
  }
  p {
    overflow-wrap: anywhere;
    white-space: pre-line;
  }
  .quiet {
    color: var(--ink-2);
    font-size: var(--text-sm);
  }
  .photo {
    display: block;
    width: 60px;
    height: 60px;
    object-fit: cover;
    border-radius: var(--radius-photo);
  }
  form {
    display: grid;
    gap: 12px;
  }
  textarea {
    min-height: 72px;
  }
  @media ${isPhone} {
    inset: auto 6px 6px;
  }
`;
const Row = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;

  h3 {
    flex: 1;
    min-width: 0;
  }
  button {
    min-height: 38px;
  }
`;

/** A foto fica ao lado do texto, pra sobrar camisa na tela. */
const Story = styled.div`
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 4px 14px;

  p {
    grid-column: 1;
  }
  a {
    grid-area: 1 / 2 / span 3;
  }
`;

type Editing = { spot: Spot; index: number | null };

/** Camisa em 3D com os pontos do dono: assinaturas, patches e tudo que tem história. */
export function MarkedShirt({ shirt, base, shape, focus, children }: { shirt: Shirt; base: string; shape: ShirtShape; focus: string | null; children: ReactNode }) {
  const { t, locale } = useT();
  const patch = usePatchShirt(shirt.id);
  const [selected, setSelected] = useState(focus);
  const [replay, setReplay] = useState(0);
  const [picking, setPicking] = useState<'new' | 'move' | null>(null);
  const [editing, setEditing] = useState<Editing | null>(null);
  const [tracing, setTracing] = useState(false);
  useEffect(() => setSelected(focus), [focus]);

  const { autographs, points } = shirt;
  const marks = useMemo<Mark3D[]>(
    () => [
      ...autographs.flatMap((a, i) => (a.spot ? [{ key: `a${i}`, label: t('marks.autograph', { name: a.signer }), spot: a.spot, ink: a.ink }] : [])),
      ...points.map((p, i) => ({ key: `p${i}`, label: p.title, spot: p.spot, ink: null })),
    ],
    [autographs, points, t]
  );
  const position = marks.findIndex((m) => m.key === selected);
  const mark = marks[position];
  const index = mark ? Number(mark.key.slice(1)) : -1;
  const autograph = mark?.key[0] === 'a' ? autographs[index] : null;
  const point = mark?.key[0] === 'p' ? points[index] : null;
  const step = (by: number) => setSelected(marks[(position + by + marks.length) % marks.length].key);

  const saveAutograph = (i: number, change: Partial<(typeof autographs)[0]>, done?: () => void) =>
    patch.mutate({ autographs: autographs.map((a, j) => (j === i ? { ...a, ...change } : a)) }, { onSuccess: done });

  function onPick(spot: Spot) {
    setPicking(null);
    if (picking === 'new') return setEditing({ spot, index: null });
    // mudar uma assinatura de lugar não mexe no traço: ele segue a tinta
    if (autograph) saveAutograph(index, { spot });
    else if (point) patch.mutate({ points: points.map((p, j) => (j === index ? { ...p, spot } : p)) });
  }
  function remove() {
    if (autograph) saveAutograph(index, { spot: null, ink: null });
    else patch.mutate({ points: points.filter((_, j) => j !== index) });
    setSelected(null);
  }

  const busy = !!(mark || editing || picking);
  return (
    <>
      <Shirt3D
        base={base}
        shape={shape}
        marks={marks}
        selected={picking || editing ? null : selected}
        onSelect={setSelected}
        replay={replay}
        onPick={picking ? onPick : undefined}
      />
      {!busy && (
        <Bar>
          {marks.length > 0 && <FilterButton onClick={() => setSelected(marks[0].key)}>{t('marks.all', { n: marks.length })}</FilterButton>}
          {shirt.isMine && <FilterButton onClick={() => setPicking('new')}>{t('marks.add')}</FilterButton>}
          {children}
        </Bar>
      )}
      {picking && (
        <Bar>
          <p role="status">{t('marks.pick')}</p>
          <FilterButton onClick={() => setPicking(null)}>{t('common.cancel')}</FilterButton>
        </Bar>
      )}
      {editing && (
        <Card>
          <PointForm
            shirt={shirt}
            editing={editing}
            saving={patch.isPending}
            onCancel={() => setEditing(null)}
            onSave={(change, key) =>
              patch.mutate(change, {
                onSuccess: () => {
                  setEditing(null);
                  setSelected(key);
                },
              })
            }
          />
        </Card>
      )}
      {mark && !editing && !picking && (
        <Card data-reading role="region" aria-label={mark.label}>
          <Row>
            <h3>{autograph?.signer ?? point!.title}</h3>
            {marks.length > 1 && (
              <>
                <IconButton aria-label={t('marks.prev')} onClick={() => step(-1)}>
                  <ArrowLeftIcon size={18} />
                </IconButton>
                <span className="quiet">{t('marks.of', { i: position + 1, n: marks.length })}</span>
                <IconButton aria-label={t('marks.next')} onClick={() => step(1)} style={{ transform: 'scaleX(-1)' }}>
                  <ArrowLeftIcon size={18} />
                </IconButton>
              </>
            )}
            <IconButton aria-label={t('common.close')} onClick={() => setSelected(null)}>
              <CloseIcon size={18} />
            </IconButton>
          </Row>
          <Story>
            <p className="quiet">
              {autograph ? [t('marks.signed'), autograph.date && formatPartialDate(autograph.date, locale), autograph.place].filter(Boolean).join(', ') : t(`kind.${point!.kind}`)}
            </p>
            {(autograph?.notes || point?.text) && <p>{autograph?.notes || point?.text}</p>}
            {(autograph?.photo || point?.photo) && (
              <a href={mediaUrl((autograph?.photo || point?.photo)!)} target="_blank" rel="noreferrer">
                <img className="photo" src={mediaUrl((autograph?.photo || point?.photo)!.replace(/\.webp$/, '_t.webp'))} alt={t('marks.photo')} />
              </a>
            )}
          </Story>
          <Row>
            {autograph?.ink && <Button onClick={() => setReplay((n) => n + 1)}>{t('ink.replay')}</Button>}
            {shirt.isMine && (
              <>
                {autograph && (
                  <Button $variant={autograph.ink ? 'quiet' : 'solid'} onClick={() => setTracing(true)}>
                    {t(autograph.ink ? 'ink.retrace' : 'ink.trace')}
                  </Button>
                )}
                {point && (
                  <Button $variant="quiet" onClick={() => setEditing({ spot: point.spot, index })}>
                    {t('common.edit')}
                  </Button>
                )}
                <Button $variant="quiet" onClick={() => setPicking('move')}>
                  {t('marks.move')}
                </Button>
                <Button $variant="quiet" disabled={patch.isPending} onClick={remove}>
                  {t('marks.remove')}
                </Button>
              </>
            )}
          </Row>
        </Card>
      )}
      {tracing && autograph?.spot && (
        <SignatureTracer
          image={`${base}/${autograph.spot.side}.webp?v=${shape.version}`}
          shape={shape}
          spot={autograph.spot}
          ink={autograph.ink}
          saving={patch.isPending}
          onClose={() => setTracing(false)}
          onSave={(ink) => saveAutograph(index, { ink }, () => setTracing(false))}
        />
      )}
    </>
  );
}

type PatchBody = Parameters<ReturnType<typeof usePatchShirt>['mutate']>[0];
interface PointFormProps {
  shirt: Shirt;
  editing: Editing;
  saving: boolean;
  onSave: (change: PatchBody, key: string) => void;
  onCancel: () => void;
}
/** Ponto novo ou edição. "O que é" também aceita uma assinatura já cadastrada na ficha. */
function PointForm({ shirt, editing: { spot, index }, saving, onSave, onCancel }: PointFormProps) {
  const { t } = useT();
  const { autographs, points } = shirt;
  const old = index === null ? null : points[index];
  const waiting = autographs.flatMap((a, i) => (a.spot ? [] : [{ i, signer: a.signer }]));
  const [what, setWhat] = useState<string>(old?.kind ?? (waiting.length ? `a${waiting[0].i}` : 'detail'));
  const [draft, setDraft] = useState<Omit<ShirtPoint, 'kind' | 'spot'>>({ title: old?.title ?? '', text: old?.text ?? '', photo: old?.photo ?? null });
  const [uploads, setUploads] = useState(0);
  const existing = /^a\d+$/.test(what);
  const { title, text, photo } = draft;

  function save() {
    if (existing) {
      const i = Number(what.slice(1));
      return onSave({ autographs: autographs.map((a, j) => (j === i ? { ...a, spot } : a)) }, what);
    }
    if (what === 'autograph')
      return onSave({ autographs: [...autographs, { signer: title, date: '', place: '', notes: text, photo, certificate: null, spot, ink: null }] }, `a${autographs.length}`);
    const next: ShirtPoint = { kind: what as PointKind, title, text, photo, spot };
    onSave({ points: index === null ? [...points, next] : points.map((p, j) => (j === index ? next : p)) }, `p${index ?? points.length}`);
  }
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
    >
      <Field label={t('marks.what')}>
        <Select value={what} onChange={(e) => setWhat(e.target.value)}>
          {index === null && (
            <>
              {waiting.map(({ i, signer }) => (
                <option key={i} value={`a${i}`}>
                  {t('marks.autograph', { name: signer })}
                </option>
              ))}
              <option value="autograph">{t('marks.newAutograph')}</option>
            </>
          )}
          {KINDS.map((k) => (
            <option key={k} value={k}>
              {t(`kind.${k}`)}
            </option>
          ))}
        </Select>
      </Field>
      {!existing && (
        <>
          <Field label={t(what === 'autograph' ? 'autographs.signer' : 'marks.name')}>
            <Input value={title} maxLength={80} required onChange={(e) => setDraft({ ...draft, title: e.target.value })} />
          </Field>
          <Field label={t('marks.text')}>
            <Textarea value={text} maxLength={1000} onChange={(e) => setDraft({ ...draft, text: e.target.value })} />
          </Field>
          <div style={{ width: 110 }}>
            <PhotoInput
              label={t('marks.photo')}
              hint={t('record.optional')}
              value={photo}
              onUploaded={([image]) => setDraft((d) => ({ ...d, photo: image.url }))}
              onRemove={() => setDraft((d) => ({ ...d, photo: null }))}
              onBusyChange={(delta) => setUploads((n) => n + delta)}
            />
          </div>
        </>
      )}
      <Row>
        <Button $variant="solid" disabled={saving || uploads > 0 || (!existing && !title.trim())}>
          {t('common.save')}
        </Button>
        <Button type="button" $variant="quiet" onClick={onCancel}>
          {t('common.cancel')}
        </Button>
      </Row>
    </form>
  );
}
