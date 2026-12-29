import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { useQuery } from '@tanstack/react-query';
import styled from 'styled-components';
import type { NeckPoint, NeckSide, NeckSides } from '@/types';
import { fetchNeck, mediaUrl } from '@/utils/api';
import { useRebuildModel3d } from '@/hooks/shirts';
import { useT } from '@/contexts/LocaleContext';
import { Button, ErrorState, FilterButton, Loading } from '@/components/ui';

type SideKey = 'f' | 'b';

const Dialog = styled.dialog`
  width: min(720px, calc(100vw - 24px));
  max-height: calc(100dvh - 24px);
  padding: 20px;
  border: 0;
  border-radius: var(--radius-lg);
  background: var(--surface);
  color: var(--ink);
  box-shadow: var(--shadow);

  &::backdrop {
    background: rgba(9, 15, 20, 0.55);
  }
  h2 {
    font-size: var(--text-lg);
  }
  > p {
    margin: 6px 0 14px;
    color: var(--ink-2);
  }
  svg {
    display: block;
    width: 100%;
    max-height: 56dvh;
    margin: 10px 0 16px;
    border-radius: var(--radius);
    background: var(--surface-2);
    touch-action: none;
  }
  circle {
    cursor: grab;
  }
  g:focus {
    outline: none;
  }
  g:focus-visible .dot {
    stroke: #ffd21f;
  }
`;
const Row = styled.div<{ $end?: boolean }>`
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  justify-content: ${({ $end }) => ($end ? 'flex-end' : 'flex-start')};
`;

/** Parte da foto em volta da gola, fixa enquanto a pessoa arrasta. */
function frameOf(side: NeckSide) {
  const xs = side.neck.map((p) => p[0]);
  const ys = side.neck.map((p) => p[1]);
  const width = Math.max(220, (Math.max(...xs) - Math.min(...xs)) * 1.9);
  const height = Math.max(width * 0.66, (Math.max(...ys) - Math.min(...ys)) * 1.6);
  return { x: (Math.max(...xs) + Math.min(...xs) - width) / 2, y: (Math.max(...ys) + Math.min(...ys) - height) / 2, width, height };
}

function NeckCanvas({ side, points, onChange }: { side: NeckSide; points: NeckPoint[]; onChange: (points: NeckPoint[]) => void }) {
  const { t } = useT();
  const svgRef = useRef<SVGSVGElement>(null);
  const [frame] = useState(() => frameOf(side));
  const [held, setHeld] = useState<number | null>(null);
  const unit = frame.width / 100;

  const move = (index: number, x: number, y: number) => {
    const inside: NeckPoint = [
      Math.min(Math.max(x, frame.x, 0), frame.x + frame.width, side.width),
      Math.min(Math.max(y, frame.y, 0), frame.y + frame.height, side.height),
    ];
    onChange(points.map((p, i) => (i === index ? inside : p)));
  };
  const onMove = (e: PointerEvent) => {
    const matrix = svgRef.current?.getScreenCTM();
    if (held === null || !matrix) return;
    const at = new DOMPoint(e.clientX, e.clientY).matrixTransform(matrix.inverse());
    move(held, at.x, at.y);
  };
  const onKey = (e: KeyboardEvent, i: number) => {
    const step = e.shiftKey ? 10 : 2;
    const by = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
    if (!by) return;
    e.preventDefault();
    move(i, points[i][0] + by[0], points[i][1] + by[1]);
  };

  return (
    <svg
      ref={svgRef}
      viewBox={`${frame.x} ${frame.y} ${frame.width} ${frame.height}`}
      onPointerMove={onMove}
      onPointerUp={() => setHeld(null)}
      onPointerCancel={() => setHeld(null)}
    >
      <image href={mediaUrl(side.image)} width={side.width} height={side.height} />
      <polyline points={points.join(' ')} fill="none" stroke="#e6007a" strokeWidth={unit * 0.5} />
      {points.map(([x, y], i) => (
        <g
          key={i}
          tabIndex={0}
          role="button"
          aria-label={t('viewer.neckPoint', { n: i + 1 })}
          onKeyDown={(e) => onKey(e, i)}
          onPointerDown={(e) => {
            svgRef.current?.setPointerCapture(e.pointerId);
            setHeld(i);
          }}
        >
          <circle cx={x} cy={y} r={unit * 3.4} fill="transparent" />
          <circle className="dot" cx={x} cy={y} r={unit * 1.3} fill="#e6007a" stroke="#fff" strokeWidth={unit * 0.4} />
        </g>
      ))}
    </svg>
  );
}

export default function NeckEditor({ shirtId, onClose }: { shirtId: string; onClose: () => void }) {
  const { t } = useT();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [side, setSide] = useState<SideKey>('f');
  const [edited, setEdited] = useState<Partial<Record<SideKey, NeckPoint[]>>>({});
  const query = useQuery({ queryKey: ['neck', shirtId], queryFn: () => fetchNeck(shirtId), gcTime: 0, staleTime: Infinity });
  const save = useRebuildModel3d(shirtId);

  useEffect(() => {
    dialogRef.current?.showModal();
  }, []);

  const sides: NeckSides = query.data?.sides ?? {};
  const current = sides[side];

  return (
    <Dialog ref={dialogRef} onClose={onClose} aria-labelledby="neck-title">
      <h2 id="neck-title">{t('viewer.adjustNeck')}</h2>
      <p>{t('viewer.neckHelp')}</p>
      {query.isPending && <Loading />}
      {query.isError && <ErrorState error={query.error} onRetry={query.refetch} />}
      {sides.b && (
        <Row>
          {(['f', 'b'] as const).map((k) => (
            <FilterButton key={k} aria-pressed={side === k} onClick={() => setSide(k)}>
              {t(k === 'f' ? 'shirtForm.front' : 'shirtForm.back')}
            </FilterButton>
          ))}
        </Row>
      )}
      {current && (
        <NeckCanvas key={side} side={current} points={edited[side] ?? current.neck} onChange={(points) => setEdited((all) => ({ ...all, [side]: points }))} />
      )}
      <Row $end>
        <Button onClick={() => dialogRef.current?.close()}>{t('common.cancel')}</Button>
        <Button
          $variant="solid"
          disabled={!Object.keys(edited).length || save.isPending}
          onClick={() => save.mutate(edited, { onSuccess: () => dialogRef.current?.close() })}
        >
          {t('viewer.neckSave')}
        </Button>
      </Row>
    </Dialog>
  );
}
