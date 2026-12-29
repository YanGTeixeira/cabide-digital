import { useEffect, useRef, useState, type PointerEvent } from 'react';
import styled from 'styled-components';
import type { Ink, Spot } from '@/types';
import type { ShirtShape } from '@/three/buildShirt';
import { useT } from '@/contexts/LocaleContext';
import { Button, Modal } from '@/components/ui';

const Dialog = styled(Modal)`
  width: min(860px, calc(100vw - 24px));

  svg {
    display: block;
    width: 100%;
    aspect-ratio: 3 / 2;
    max-height: 54dvh;
    border-radius: var(--radius);
    background: var(--surface-2);
    cursor: crosshair;
    touch-action: none;
  }
  image {
    /* caneta escura em tecido escuro: ajuda a enxergar por onde passar */
    filter: contrast(1.45) brightness(1.15);
  }
`;
const Row = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px 20px;
  margin-top: 14px;

  label {
    display: flex;
    align-items: center;
    gap: 8px;
    font-weight: 600;
  }
  input {
    width: 130px;
    accent-color: var(--accent);
  }
  .end {
    display: flex;
    gap: 10px;
    margin-left: auto;
  }
`;

interface TracerProps {
  image: string;
  shape: ShirtShape;
  spot: Spot;
  ink: Ink | null;
  saving: boolean;
  onSave: (ink: Ink) => void;
  onClose: () => void;
}

/** A pessoa passa por cima da assinatura; guardamos o caminho e o ritmo. */
export function SignatureTracer({ image, shape, spot, ink, saving, onSave, onClose }: TracerProps) {
  const { t } = useT();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const groupRef = useRef<SVGGElement>(null);
  const [strokes, setStrokes] = useState<Ink['strokes']>(ink?.strokes ?? []);
  const [width, setWidth] = useState(ink?.width ?? 2.5);
  const [area, setArea] = useState(110);
  const drawing = useRef(false);
  const started = useRef(0);
  const [half, top, height] = shape.frame;
  // a textura das costas é guardada espelhada; aqui ela aparece como na camisa
  const flip = spot.side === 'back' ? -1 : 1;

  useEffect(() => {
    dialogRef.current?.showModal();
  }, []);

  const pointAt = (e: { clientX: number; clientY: number; timeStamp: number }): Ink['strokes'][0][0] => {
    const { x, y } = new DOMPoint(e.clientX, e.clientY).matrixTransform(groupRef.current!.getScreenCTM()!.inverse());
    return [Math.round(x * 10) / 10, Math.round(y * 10) / 10, Math.max(0, Math.round(e.timeStamp - started.current))];
  };
  const onDown = (e: PointerEvent<SVGSVGElement>) => {
    if (!e.isPrimary || drawing.current) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drawing.current = true;
    // continua o relógio de onde parou, mesmo depois de desfazer
    const last = strokes.at(-1)?.at(-1)?.[2];
    if (last === undefined) started.current = e.timeStamp;
    else if (!started.current || e.timeStamp - started.current - last > 400) started.current = e.timeStamp - last - 250;
    const first = pointAt(e);
    setStrokes((all) => [...all, [first]]);
  };
  const onMove = (e: PointerEvent) => {
    if (!drawing.current || !e.isPrimary) return;
    const native = e.nativeEvent;
    const events = native.getCoalescedEvents?.() ?? [];
    const fresh = (events.length ? events : [native]).map(pointAt);
    setStrokes((all) => {
      const stroke = [...all[all.length - 1]];
      for (const p of fresh) {
        const last = stroke[stroke.length - 1];
        if (Math.hypot(p[0] - last[0], p[1] - last[1]) > 0.4) stroke.push(p);
      }
      return [...all.slice(0, -1), stroke];
    });
  };
  const stop = () => (drawing.current = false);

  return (
    <Dialog ref={dialogRef} onClose={onClose} aria-labelledby="trace-title">
      <h2 id="trace-title">{t('ink.trace')}</h2>
      <p>{t('ink.help')}</p>
      <svg
        viewBox={`${spot.x * flip - area / 2} ${spot.y - area / 3} ${area} ${(area * 2) / 3}`}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={stop}
        onPointerCancel={stop}
      >
        <g ref={groupRef} transform={`scale(${flip} 1)`}>
          <image href={image} x={-half} y={-top} width={half * 2} height={height} preserveAspectRatio="none" />
          {strokes.map((stroke, i) => (
            <polyline
              key={i}
              points={(stroke.length > 1 ? stroke : [stroke[0], stroke[0]]).map((p) => `${p[0]},${p[1]}`).join(' ')}
              fill="none"
              stroke="#ff2d8a"
              strokeOpacity={0.55}
              strokeWidth={width}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          ))}
        </g>
      </svg>
      <Row>
        <label>
          {t('ink.width')}
          <input type="range" min={1} max={8} step={0.5} value={width} onChange={(e) => setWidth(Number(e.target.value))} />
        </label>
        <label>
          {t('ink.area')}
          <input type="range" min={40} max={260} step={10} value={area} onChange={(e) => setArea(Number(e.target.value))} />
        </label>
        <Button type="button" $variant="quiet" disabled={!strokes.length} onClick={() => setStrokes(strokes.slice(0, -1))}>
          {t('ink.undo')}
        </Button>
        <Button type="button" $variant="quiet" disabled={!strokes.length} onClick={() => setStrokes([])}>
          {t('ink.clear')}
        </Button>
        <div className="end">
          <Button type="button" onClick={() => dialogRef.current?.close()}>
            {t('common.cancel')}
          </Button>
          <Button type="button" $variant="solid" disabled={!strokes.length || saving} onClick={() => onSave({ strokes, width })}>
            {t('common.save')}
          </Button>
        </div>
      </Row>
    </Dialog>
  );
}
