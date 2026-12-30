import { useMemo } from 'react';
import styled from 'styled-components';
import type { History, TrophyLevel } from '@/types';
import * as api from '@/utils/api';
import { cupModel, type Win } from '@/utils/cups';
import { slug } from '@/utils/format';
import { useT } from '@/contexts/LocaleContext';

export const LEVELS: TrophyLevel[] = ['international', 'national', 'regional', 'state', 'city', 'friendly'];
/** Quanto maior a conquista, maior a taça. */
const HEIGHT: Record<TrophyLevel, number> = { international: 176, national: 160, regional: 138, state: 114, city: 84, friendly: 78 };

/** Armário escuro com a luz vindo de cima. As cores são da sala, iguais no claro e no escuro. */
const Cabinet = styled.section`
  margin-top: 40px;
  padding: 32px clamp(16px, 4vw, 48px) 44px;
  border: 10px solid #3b2618;
  border-radius: var(--radius-photo);
  background: radial-gradient(60% 260px at 50% 0, rgba(255, 226, 170, 0.32), transparent), linear-gradient(#22180f, #15100b);
  color: #f6ecdc;

  > p {
    margin-top: 4px;
    color: #cdbda4;
  }
  /* competição de poucas taças divide a linha com a vizinha */
  .shelves {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-end;
    column-gap: clamp(16px, 3vw, 40px);
  }
  .shelves > div {
    flex: 1 1 100%;
    min-width: 0;
  }
  .shelves > .few {
    flex-basis: 240px;
  }
  h3 {
    margin: 36px 0 0;
    font-size: var(--text-lg);
    font-weight: 700;
  }
  h3 span {
    color: #cdbda4;
    font-weight: 500;
  }
  ul {
    display: flex;
    flex-wrap: wrap;
    margin: 0;
    padding: 0;
    overflow: hidden;
    list-style: none;
  }
  li {
    position: relative;
    padding-top: 18px;
  }
  /* o vidro da prateleira vai até o fim da linha; a lista corta a sobra */
  li::after {
    content: '';
    position: absolute;
    bottom: 34px;
    left: 0;
    width: 1400px;
    height: 7px;
    background: linear-gradient(rgba(214, 238, 240, 0.5), rgba(150, 190, 196, 0.16));
    pointer-events: none;
  }
  button {
    display: grid;
    justify-items: center;
    min-width: 66px;
    padding: 0 7px;
    border: 0;
    background: none;
    color: inherit;
  }
  button:focus-visible {
    outline: 2px solid #ffd977;
    outline-offset: -3px;
  }
  img {
    position: relative;
    z-index: 1;
    display: block;
    filter: drop-shadow(0 5px 6px rgba(0, 0, 0, 0.55));
    transition: filter 0.2s;
  }
  img {
    object-fit: contain;
    object-position: bottom;
  }
  button:hover img {
    filter: drop-shadow(0 0 12px rgba(255, 214, 120, 0.65));
  }
  b {
    margin-top: 13px;
    padding: 0 7px;
    border-radius: 2px;
    background: linear-gradient(#e6c677, #b98f3d);
    color: #2a1c08;
    font-size: var(--text-sm);
    font-weight: 750;
    line-height: 21px;
    font-variant-numeric: tabular-nums;
  }
  @media (max-width: 560px) {
    .shelves > .few {
      flex-basis: 116px;
    }
    h3 {
      font-size: var(--text-md);
    }
    button {
      min-width: 52px;
      padding: 0 3px;
    }
    img {
      zoom: 0.66;
    }
    b {
      padding: 0 5px;
    }
  }
`;

/** Foto da taça 3D; ver tools/tacas.ts. */
export function Cup({ win, height = HEIGHT[win.level] }: { win: Win; height?: number }) {
  return <img src={`/tacas/${cupModel(win)}.webp`} alt="" height={height} width={height * 0.8} loading="lazy" />;
}

export function TrophyRoom({ trophies, onOpen }: { trophies: History[]; onOpen: (h: History) => void }) {
  const { t } = useT();
  const shelves = useMemo(() => {
    const groups = new Map<string, History[]>();
    for (const h of trophies) {
      const key = `${LEVELS.indexOf(h.level!)}/${slug(h.name)}`;
      groups.set(key, [...(groups.get(key) ?? []), h]);
    }
    return [...groups].sort(([a, x], [b, y]) => Number(a[0]) - Number(b[0]) || y.length - x.length || x[0].year! - y[0].year!).map(([, list]) => list);
  }, [trophies]);
  return (
    <Cabinet id="trofeus">
      <h2>{t('team.trophies')}</h2>
      <p>{t('team.trophiesHint')}</p>
      <div className="shelves">
        {shelves.map((list) => (
          <div key={list[0].id} className={list.length < 3 ? 'few' : undefined}>
            <h3>
              {list[0].name} {list.length > 1 && <span>({list.length})</span>}
            </h3>
            <ul>
              {list.map((h) => (
                <li key={h.id}>
                  <button onClick={() => onOpen(h)} aria-label={`${h.name}, ${h.year}`}>
                    {h.thumb ? (
                      <img src={api.mediaUrl(h.thumb)} alt="" height={HEIGHT[h.level!]} width={HEIGHT[h.level!] * 0.8} loading="lazy" />
                    ) : (
                      <Cup win={{ name: h.name, level: h.level!, year: h.year }} />
                    )}
                    <b>{h.year}</b>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </Cabinet>
  );
}
