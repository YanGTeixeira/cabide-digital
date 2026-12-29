import { useEffect, useRef, useState } from 'react';
import styled from 'styled-components';
import type { ShirtSummary } from '@/types';
import { mediaUrl } from '@/utils/api';
import { formatPrice } from '@/utils/format';
import { createWardrobe } from '@/three/wardrobe';
import { useT } from '@/contexts/LocaleContext';
import { Button, ButtonLink } from '@/components/ui';

const Closet = styled.div`
  position: relative;
  height: clamp(420px, 62vh, 620px);
  overflow: hidden;
  border: 10px solid #3a281c;
  border-radius: var(--radius);
  background: #3a281c;
  perspective: 1600px;
  scroll-margin: calc(var(--nav-height) + 24px) 0;

  canvas {
    display: block;
    touch-action: pan-y;
    cursor: pointer;
  }
  &[data-out] canvas {
    cursor: grab;
  }
`;

const Door = styled.div<{ $side: 'left' | 'right' }>`
  position: absolute;
  inset: 0 ${({ $side }) => ($side === 'left' ? '50% 0 0' : '0 0 50%')};
  border: 1px solid #22160e;
  background:
    linear-gradient(90deg, rgba(0, 0, 0, 0.18), transparent 12% 88%, rgba(0, 0, 0, 0.18)),
    repeating-linear-gradient(90deg, #5b4030 0 3px, #573c2d 3px 7px, #60442f 7px 9px);
  transform-origin: ${({ $side }) => $side} center;
  transition: transform 1.1s cubic-bezier(0.6, 0, 0.2, 1), visibility 0s 1.1s;

  &::after {
    content: '';
    position: absolute;
    top: 44%;
    ${({ $side }) => ($side === 'left' ? 'right' : 'left')}: 16px;
    width: 7px;
    height: 84px;
    border-radius: 4px;
    background: linear-gradient(90deg, #dfe5e9, #8c9aa5);
  }
  [data-open] > & {
    visibility: hidden;
    pointer-events: none;
    transform: rotateY(${({ $side }) => ($side === 'left' ? -105 : 105)}deg);
  }
  @media (prefers-reduced-motion: reduce) {
    transition: none;
  }
`;

const Caption = styled.p`
  min-height: 1.5em;
  margin: 12px 0 0;
  color: var(--ink-2);
  text-align: center;

  b {
    color: var(--ink);
  }
`;

const Card = styled.div`
  position: absolute;
  top: 50%;
  right: 5%;
  display: grid;
  gap: 6px;
  width: min(300px, 36%);
  padding: 20px;
  border-radius: var(--radius-lg);
  background: var(--surface);
  box-shadow: var(--shadow);
  transform: translateY(-50%);

  img {
    width: 72px;
    height: 90px;
    border-radius: var(--radius-photo);
    object-fit: cover;
  }
  h3,
  p {
    margin: 0;
    overflow-wrap: anywhere;
  }
  p {
    color: var(--ink-2);
  }
  div {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    margin-top: 10px;
  }
  @media (max-width: 780px) {
    inset: auto 8px 8px;
    width: auto;
    padding: 12px 14px;
    gap: 2px;
    transform: none;

    img {
      display: none;
    }
  }
`;

const about = (shirt: ShirtSummary) => [shirt.team, shirt.year].filter(Boolean).join(', ');

export default function Wardrobe({ shirts }: { shirts: ShirtSummary[] }) {
  const { t, locale } = useT();
  const paneRef = useRef<HTMLDivElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const cabinet = useRef<ReturnType<typeof createWardrobe> | null>(null);
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);
  const [open, setOpen] = useState(false);
  const [failed, setFailed] = useState(false);
  const [hovered, setHovered] = useState<number | null>(null);
  const [selected, setSelected] = useState<number | null>(null);

  // só remonta a cena se a coleção mudar de verdade, não a cada atualização da lista
  const key = shirts.map((s) => `${s.id}${s.model3d}${s.color}`).join();
  useEffect(() => {
    setSelected(null);
    setHovered(null);
    try {
      cabinet.current = createWardrobe(paneRef.current!, shirts, {
        still: matchMedia('(prefers-reduced-motion: reduce)').matches,
        onHover: setHovered,
        onSelect: setSelected,
        onReady: () => setOpen(true),
      });
    } catch {
      setFailed(true); // sem WebGL
    }
    return () => {
      cabinet.current?.dispose();
      cabinet.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  // o cabeçalho do perfil é alto: mostra o armário inteiro ao entrar no modo
  useEffect(() => {
    paneRef.current?.scrollIntoView({ block: 'nearest' });
  }, []);

  useEffect(() => {
    cabinet.current?.select(selected);
    if (selected === null) return;
    cardRef.current?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && putBack();
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected]);

  function putBack() {
    const last = selected;
    setSelected(null);
    if (last !== null) requestAnimationFrame(() => buttons.current[last]?.focus({ preventScroll: true }));
  }

  if (failed) return <p role="alert">{t('wardrobe.error')}</p>;
  const out = selected === null ? null : shirts[selected];
  const near = hovered === null ? null : shirts[hovered];
  return (
    <>
      <Closet ref={paneRef} data-open={open || undefined} data-out={out ? '' : undefined}>
        <Door $side="left" />
        <Door $side="right" />
        {/* o mesmo passeio pelas camisas, pra teclado e leitor de tela */}
        <ul className="sr-only">
          {shirts.map((s, i) => (
            <li key={s.id}>
              <button
                ref={(el) => {
                  buttons.current[i] = el;
                }}
                onFocus={(e) => e.target.matches(':focus-visible') && cabinet.current?.hover(i)}
                onClick={() => setSelected(i)}
              >
                {[s.name, about(s)].filter(Boolean).join(', ')}
              </button>
            </li>
          ))}
        </ul>
        {out && (
          <Card ref={cardRef} tabIndex={-1}>
            {!out.model3d && out.thumb && <img src={mediaUrl(out.thumb)} alt="" />}
            <h3>{out.name}</h3>
            {about(out) && <p>{about(out)}</p>}
            {out.status !== 'colecao' && (
              <p>{out.status === 'venda' && out.price != null ? formatPrice(out.price, locale) : t(`status.${out.status}`)}</p>
            )}
            <div>
              <ButtonLink to={`/camisas/${out.id}`}>{t('wardrobe.open')}</ButtonLink>
              <Button onClick={putBack}>{t('wardrobe.putBack')}</Button>
            </div>
          </Card>
        )}
      </Closet>
      <Caption>
        {out ? null : near ? (
          <>
            <b>{near.name}</b> {about(near)}
          </>
        ) : (
          t('wardrobe.hint')
        )}
      </Caption>
    </>
  );
}
