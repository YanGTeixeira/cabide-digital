import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import styled from 'styled-components';
import type { History } from '@/types';
import * as api from '@/utils/api';
import { stadiumOf } from '@/utils/stadiums';
import { useT } from '@/contexts/LocaleContext';
import { useWhen } from '@/hooks/useWhen';
import { Button } from '@/components/ui';
import { SourceText } from '@/components/ClubStory';
import { Linked } from '@/components/Linked';
import type { StadiumHandle } from '@/components/Stadium3D';

const Stadium3D = lazy(() => import('@/components/Stadium3D'));

const Section = styled.section`
  margin-top: 56px;
  scroll-margin-top: 80px;
`;
const Home = styled.article`
  display: grid;
  grid-template-columns: minmax(0, 1.7fr) minmax(0, 1fr);
  gap: 20px 40px;
  padding: 24px 0 48px;
  border-top: 2px solid var(--ink);

  > header {
    grid-column: 1 / -1;
  }
  h3 {
    margin: 0;
    font-size: var(--text-xl);
    font-weight: 800;
    letter-spacing: -0.02em;
    line-height: 1.15;
  }
  h3 button {
    padding: 0;
    border: 0;
    background: none;
    color: inherit;
    font: inherit;
    letter-spacing: inherit;
    text-align: left;
    overflow-wrap: anywhere;
  }
  h3 button:hover {
    text-decoration: underline;
  }
  header small {
    display: block;
    margin-top: 4px;
    color: var(--ink-2);
    font-size: var(--text-md);
    font-variant-numeric: tabular-nums;
  }
  header p {
    max-width: 66ch;
    margin: 12px 0 0;
    line-height: 1.6;
    overflow-wrap: anywhere;
    white-space: pre-line;
  }
  &[data-plain] {
    grid-template-columns: minmax(0, 1fr);
  }
  @media (max-width: 900px) {
    grid-template-columns: minmax(0, 1fr);
  }
`;
const Stage = styled.figure`
  margin: 0;

  .view {
    position: relative;
    aspect-ratio: 3 / 2;
    overflow: hidden;
    border-radius: var(--radius-photo);
    background: linear-gradient(#bcd2df, #e6ebe8);
  }
  .view[data-night] {
    background: linear-gradient(#0a111b, #1a2534);
  }
  .view > p {
    position: absolute;
    inset: 0;
    display: grid;
    place-items: center;
    margin: 0;
    padding: 20px;
    color: #26333c;
    text-align: center;
  }
  .tools {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    margin-top: 10px;
  }
  figcaption {
    margin-top: 10px;
    color: var(--ink-2);
    font-size: var(--text-sm);
    line-height: 1.5;
  }
  img {
    display: block;
    width: 100%;
    border-radius: var(--radius-photo);
  }
`;
const Works = styled.ol`
  align-self: start;
  margin: 0;
  padding: 0;
  list-style: none;

  li {
    position: relative;
    padding: 0 0 6px 24px;
    border-left: 2px solid var(--line);
  }
  li:last-child {
    border-color: transparent;
  }
  li::before {
    content: '';
    position: absolute;
    top: 14px;
    left: -7px;
    width: 12px;
    height: 12px;
    border: 2px solid var(--ink-2);
    border-radius: 50%;
    background: var(--bg);
  }
  li[data-on]::before {
    border-color: var(--ink);
    background: var(--ink);
  }
  button {
    display: grid;
    grid-template-columns: 48px minmax(0, 1fr);
    gap: 8px;
    width: 100%;
    min-height: 40px;
    align-items: baseline;
    padding: 8px 0;
    border: 0;
    background: none;
    color: inherit;
    font: inherit;
    text-align: left;
    overflow-wrap: anywhere;
  }
  button span {
    color: var(--ink-2);
    font-variant-numeric: tabular-nums;
  }
  li[data-on] b,
  li[data-on] span {
    color: var(--ink);
    font-weight: 750;
  }
  b {
    font-weight: 550;
  }
  button:hover b {
    text-decoration: underline;
  }
  p {
    margin: 0 0 8px;
    line-height: 1.55;
    overflow-wrap: anywhere;
    white-space: pre-line;
  }
  small {
    display: block;
    margin-bottom: 10px;
    color: var(--ink-2);
    font-size: var(--text-sm);
    overflow-wrap: anywhere;
  }
`;

/** Só monta a maquete quando ela chega perto da tela. */
function useNear() {
  const ref = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);
  useEffect(() => {
    const watch = new IntersectionObserver(([entry]) => setNear(entry.isIntersecting), { rootMargin: '300px' });
    watch.observe(ref.current!);
    return () => watch.disconnect();
  }, []);
  return [ref, near] as const;
}

function Maquette({ item, year }: { item: History; year: number }) {
  const { t } = useT();
  const known = stadiumOf(item.name)!;
  const [ref, near] = useNear();
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [night, setNight] = useState(false);
  const handle = useRef<StadiumHandle | null>(null);
  const standing = !item.until || year < item.until;
  const lights = year >= known.lights && standing;
  const dark = night && lights;
  useEffect(() => {
    if (!near) setReady(false);
  }, [near]);
  return (
    <Stage>
      <div ref={ref} className="view" data-night={dark || undefined} role="img" aria-label={t('stadium.alt', { name: item.name, year })}>
        {!ready && <p>{t(failed ? 'stadium.no3d' : 'common.loading')}</p>}
        {near && !failed && (
          <Suspense>
            <Stadium3D model={known.model} year={year} night={dark} handle={handle} onReady={() => setReady(true)} onFail={() => setFailed(true)} />
          </Suspense>
        )}
      </div>
      {!failed && (
        <div className="tools">
          <Button type="button" onClick={() => handle.current?.zoom(0.8)}>
            {t('stadium.closer')}
          </Button>
          <Button type="button" onClick={() => handle.current?.zoom(1.25)}>
            {t('stadium.farther')}
          </Button>
          {lights && (
            <Button type="button" aria-pressed={night} onClick={() => setNight(!night)}>
              {t(night ? 'stadium.day' : 'stadium.night')}
            </Button>
          )}
        </div>
      )}
      <figcaption>{t(typeof known.model === 'string' ? 'stadium.model' : 'stadium.modelOne')}</figcaption>
    </Stage>
  );
}

function Ground({ item, onOpen }: { item: History; onOpen: (h: History) => void }) {
  const when = useWhen();
  const known = stadiumOf(item.name);
  const { works } = item;
  const [picked, setPicked] = useState<number | null>(null);
  // começa na época de que há mais fotos; sem maquete, na primeira
  const start = known ? works.reduce((best, w, i) => (w.year <= known.show ? i : best), 0) : 0;
  const on = picked !== null && picked < works.length ? picked : start;
  const visual = !!known || !!item.photo;
  return (
    <Home data-plain={!visual || !works.length || undefined}>
      <header>
        <h3>
          <button onClick={() => onOpen(item)}>{item.name}</button>
        </h3>
        <small>{when(item)}</small>
        {item.text && (
          <p>
            <Linked text={item.text} mentions={item.mentions} />
          </p>
        )}
      </header>
      {known ? (
        <Maquette item={item} year={works[on]?.year ?? Math.min(known.show, item.until ?? known.show)} />
      ) : (
        item.photo && (
          <Stage>
            <img src={api.mediaUrl(item.photo)} alt="" loading="lazy" />
          </Stage>
        )
      )}
      {works.length > 0 && (
        <Works>
          {works.map((w, i) => (
            <li key={i} data-on={i === on || undefined}>
              <button aria-expanded={i === on} onClick={() => setPicked(i)}>
                <span>{w.year}</span>
                <b>{w.title}</b>
              </button>
              {i === on && (
                <>
                  {w.text && (
                    <p>
                      <Linked text={w.text} mentions={item.mentions} />
                    </p>
                  )}
                  {w.source && (
                    <small>
                      <SourceText source={w.source} />
                    </small>
                  )}
                </>
              )}
            </li>
          ))}
        </Works>
      )}
    </Home>
  );
}

/** As casas do time: cada estádio com a maquete e o que mudou nele ao longo dos anos. */
export function Stadiums({ stadiums, onOpen }: { stadiums: History[]; onOpen: (h: History) => void }) {
  const { t } = useT();
  if (!stadiums.length) return null;
  return (
    <Section id="estadios">
      <h2 style={{ marginBottom: 20 }}>{t('team.stadiums')}</h2>
      {stadiums.map((s) => (
        <Ground key={s.id} item={s} onOpen={onOpen} />
      ))}
    </Section>
  );
}
