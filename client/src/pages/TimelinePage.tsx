import { useEffect, useMemo, useRef } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import styled, { keyframes } from 'styled-components';
import type { ShirtSummary, SponsorCard } from '@/types';
import * as api from '@/utils/api';
import { slug } from '@/utils/format';
import { useT } from '@/contexts/LocaleContext';
import { useSponsors } from '@/hooks/sponsors';
import { useTitle } from '@/hooks/useTitle';
import { EmptyState, ErrorState, FilterBar, FilterButton, Loading, PageHeader } from '@/components/ui';
import { ArrowLeftIcon } from '@/components/icons';

const NO_YEAR = 0; // parada das camisas sem ano, sempre a última

/** A régua: todo ano tem um risco, e os que têm camisa viram botão, mais alto quanto mais camisas. */
const Ruler = styled.div`
  position: relative;
  display: flex;
  align-items: flex-end;
  margin: 20px 0 8px;
  overflow-x: auto;
  scrollbar-width: none;
  border-bottom: 2px solid var(--ink);

  > i {
    flex: 1 0 9px;
    max-width: 40px;
    height: 8px;
    background: linear-gradient(var(--steel), var(--steel)) center / 1px 100% no-repeat;
  }
  /* décadas sem camisa: riscos mais juntos, pra não virar um deserto */
  > i[data-long] {
    flex: 0 0 3px;
  }
  button {
    flex: 0 0 auto;
    display: grid;
    justify-items: center;
    align-content: end;
    gap: 6px;
    min-width: 46px;
    height: 84px;
    padding: 0 5px;
    border: 0;
    background: none;
    color: var(--ink-2);
    font-size: var(--text-sm);
    font-weight: 600;
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }
  button::after {
    content: '';
    width: 6px;
    height: var(--bar);
    background: var(--steel);
  }
  button:hover {
    color: var(--ink);
  }
  button:focus-visible {
    outline-offset: -2px;
  }
  button[aria-current] {
    color: var(--accent-text);
    font-weight: 800;
  }
  button[aria-current]::after {
    width: 12px;
    background: var(--accent-text);
  }
`;
const arrive = keyframes`
  from {
    opacity: 0;
    transform: translateX(calc(var(--way) * 56px));
  }
`;
const Stage = styled.section`
  overflow: clip;
  touch-action: pan-y pinch-zoom;

  @media (prefers-reduced-motion: no-preference) {
    [data-stop] {
      animation: ${arrive} 0.32s cubic-bezier(0.2, 0.7, 0.2, 1);
    }
  }
`;
const Year = styled.div`
  display: grid;
  grid-template-columns: 1fr auto 1fr;
  align-items: center;
  gap: 8px;
  margin: 12px 0 20px;

  h2 {
    font-size: clamp(4rem, 21vw, 11rem);
    font-weight: 850;
    line-height: 0.95;
    letter-spacing: -0.045em;
    font-variant-numeric: tabular-nums;
  }
  h2.words {
    font-size: clamp(2.25rem, 9vw, 5rem);
    letter-spacing: -0.02em;
  }
  button {
    display: inline-flex;
    align-items: center;
    justify-self: start;
    gap: 6px;
    min-width: 44px;
    min-height: 48px;
    padding: 0 8px;
    border: 0;
    border-radius: var(--radius);
    background: none;
    font-size: var(--text-lg);
    font-weight: 700;
    font-variant-numeric: tabular-nums;
  }
  button:last-child {
    justify-self: end;
  }
  button:last-child svg {
    transform: scaleX(-1);
  }
  button:hover {
    background: var(--surface-2);
  }
  button:disabled {
    visibility: hidden;
  }
  @media (max-width: 560px) {
    button {
      flex-direction: column;
      gap: 0;
      padding: 0;
      font-size: var(--text-sm);
    }
    button:last-child {
      flex-direction: column-reverse;
    }
  }
`;
const Shirts = styled.ul`
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 32px 24px;
  margin: 0;
  padding: 0;
  list-style: none;

  li {
    flex: 0 1 270px;
    min-width: 0;
  }
  img,
  .photo {
    display: block;
    width: 100%;
    aspect-ratio: 4 / 5;
    object-fit: cover;
    border-radius: var(--radius-photo);
    background: var(--surface-2);
  }
  b {
    display: block;
    margin-top: 12px;
    overflow-wrap: anywhere;
    font-weight: 700;
    line-height: 1.3;
  }
  a:hover b {
    text-decoration: underline;
  }
  p {
    margin: 4px 0 0;
    color: var(--ink-2);
    font-size: var(--text-sm);
    line-height: 1.5;
    overflow-wrap: anywhere;
  }
  .about {
    display: -webkit-box;
    overflow: hidden;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 5;
  }
  p a {
    color: var(--ink);
    text-decoration: underline;
  }
  /* sozinha no ano, ganha a parede toda */
  &[data-one] li {
    display: grid;
    grid-template-columns: minmax(0, 340px) minmax(0, 300px);
    align-items: center;
    gap: 32px;
    flex-basis: auto;
  }
  &[data-one] .about {
    font-size: var(--text-md);
    -webkit-line-clamp: 12;
  }
  @media (max-width: 640px) {
    gap: 28px 16px;

    li {
      flex-basis: calc(50% - 8px);
    }
    &:not([data-one]) .about {
      display: none;
    }
    &[data-one] li {
      grid-template-columns: minmax(0, 300px);
      gap: 0;
    }
  }
`;

function Line({ shirts, sponsors, owner }: { shirts: ShirtSummary[]; sponsors: SponsorCard[]; owner: string }) {
  const { t } = useT();
  // na URL: quem abre uma camisa e volta cai no mesmo time e ano
  const [params, setParams] = useSearchParams();
  const ruler = useRef<HTMLDivElement>(null);
  const way = useRef(1);
  const touch = useRef<{ x: number; y: number } | null>(null);

  const teams = useMemo(() => {
    const groups = new Map<string, { key: string; name: string; shirts: ShirtSummary[] }>();
    for (const s of shirts) {
      const key = slug(s.team);
      if (!groups.has(key)) groups.set(key, { key, name: s.team, shirts: [] });
      groups.get(key)!.shirts.push(s);
    }
    return [...groups.values()].sort((a, b) => Number(!a.key) - Number(!b.key) || b.shirts.length - a.shirts.length || a.name.localeCompare(b.name));
  }, [shirts]);
  const team = teams.find((g) => g.key === params.get('time')) ?? teams[0];
  const stops = useMemo(() => {
    const years = new Map<number, ShirtSummary[]>();
    for (const s of team.shirts) years.set(s.year ?? NO_YEAR, [...(years.get(s.year ?? NO_YEAR) ?? []), s]);
    return [...years].sort(([a], [b]) => (a || Infinity) - (b || Infinity) || 0).map(([year, list]) => ({ year, shirts: list }));
  }, [team]);
  const at = Math.max(0, stops.findIndex((s) => params.has('ano') && s.year === Number(params.get('ano'))));
  const { year, shirts: current } = stops[at];
  const label = (y: number) => (y ? String(y) : t('timeline.noYear'));

  const go = (to: number) => {
    if (to === at || !stops[to]) return;
    way.current = to > at ? 1 : -1;
    setParams({ time: team.key, ano: String(stops[to].year) }, { replace: true, preventScrollReset: true });
  };
  const goRef = useRef(go);
  goRef.current = go;
  const atRef = useRef(at);
  atRef.current = at;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || (e.target as HTMLElement).closest?.('input, textarea, select, dialog')) return;
      const by = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
      if (!by) return;
      e.preventDefault();
      goRef.current(atRef.current + by);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  // a parada atual fica no meio da régua; scrollIntoView mexeria na página também
  useEffect(() => {
    const box = ruler.current!;
    const mark = box.querySelector<HTMLElement>('[aria-current]');
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (mark) box.scrollTo({ left: mark.offsetLeft - (box.clientWidth - mark.offsetWidth) / 2, behavior: calm ? 'auto' : 'smooth' });
  }, [at, team]);
  // as fotos vizinhas já ficam prontas
  useEffect(() => {
    for (const s of [...(stops[at + 1]?.shirts ?? []), ...(stops[at - 1]?.shirts ?? [])]) if (s.thumb) new Image().src = api.mediaUrl(s.thumb);
  }, [at, stops]);

  const most = Math.max(...stops.map((s) => s.shirts.length));
  return (
    <>
      {teams.length > 1 && (
        <FilterBar role="group" aria-label={t('timeline.teams')}>
          {teams.map((g) => (
            <FilterButton key={g.key} aria-pressed={g === team} onClick={() => setParams({ time: g.key }, { replace: true })}>
              {g.name || t('timeline.noTeam')} ({g.shirts.length})
            </FilterButton>
          ))}
        </FilterBar>
      )}
      <Ruler ref={ruler} role="group" aria-label={t('timeline.years')}>
        {stops.flatMap((s, i) => {
          const before = stops[i - 1]?.year;
          const gap = before && s.year ? s.year - before - 1 : 0;
          return [
            ...Array.from({ length: gap }, (_, k) => <i key={before! + k + 1} data-long={gap > 12 || undefined} />),
            <button key={`y${s.year}`} aria-current={i === at ? 'date' : undefined} onClick={() => go(i)} style={{ ['--bar' as string]: `${14 + (s.shirts.length / most) * 34}px` }}>
              {label(s.year)}
            </button>,
          ];
        })}
      </Ruler>
      <Stage
        onTouchStart={(e) => {
          touch.current = e.touches.length === 1 ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : null;
        }}
        onTouchEnd={(e) => {
          if (!touch.current) return;
          const dx = e.changedTouches[0].clientX - touch.current.x;
          const dy = e.changedTouches[0].clientY - touch.current.y;
          touch.current = null;
          if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 2) go(at + (dx < 0 ? 1 : -1));
        }}
        style={{ ['--way' as string]: way.current }}
      >
        <Year>
          <button disabled={!at} aria-label={at ? t('timeline.back', { year: label(stops[at - 1].year) }) : undefined} onClick={() => go(at - 1)}>
            <ArrowLeftIcon size={24} />
            {at > 0 && label(stops[at - 1].year)}
          </button>
          <h2 aria-live="polite" className={year ? undefined : 'words'}>
            {label(year)}
          </h2>
          <button disabled={at === stops.length - 1} aria-label={stops[at + 1] ? t('timeline.on', { year: label(stops[at + 1].year) }) : undefined} onClick={() => go(at + 1)}>
            {stops[at + 1] && label(stops[at + 1].year)}
            <ArrowLeftIcon size={24} />
          </button>
        </Year>
        <Shirts key={`${team.key}/${year}`} data-stop data-one={current.length === 1 || undefined}>
          {current.map((s) => {
            const on = sponsors.filter((x) => x.shirts.includes(s.id));
            return (
              <li key={s.id}>
                <Link to={`/camisas/${s.id}`} aria-hidden tabIndex={-1}>
                  {s.thumb ? <img src={api.mediaUrl(s.thumb)} alt="" /> : <div className="photo" style={{ background: s.color ?? undefined }} />}
                </Link>
                <div>
                  <Link to={`/camisas/${s.id}`}>
                    <b>{s.name}</b>
                  </Link>
                  {s.player && <p>{[s.player, s.number].filter(Boolean).join(', ')}</p>}
                  {s.details && <p className="about">{s.details}</p>}
                  {on.length > 0 && (
                    <p>
                      {t('record.sponsors')}:{' '}
                      {on.map((x, i) => (
                        <span key={x.slug}>
                          {i > 0 && ', '}
                          <Link to={`/pessoas/${owner}/patrocinadores/${x.slug}`}>{x.name}</Link>
                        </span>
                      ))}
                    </p>
                  )}
                </div>
              </li>
            );
          })}
        </Shirts>
      </Stage>
    </>
  );
}

/** A coleção ano a ano, um time por vez. */
export function TimelinePage() {
  const id = useParams().id!;
  const { t } = useT();
  const person = useQuery({ queryKey: ['user', id], queryFn: () => api.fetchUser(id) });
  const shirts = useQuery({ queryKey: ['userShirts', id], queryFn: () => api.fetchUserShirts(id), select: (d) => d.shirts });
  const sponsors = useSponsors(id).data ?? [];
  useTitle(t('timeline.title'));
  if (person.isError) return <ErrorState error={person.error} onRetry={person.refetch} />;
  if (shirts.isError) return <ErrorState error={shirts.error} onRetry={shirts.refetch} />;
  if (!person.data || !shirts.data) return <Loading />;
  return (
    <>
      <PageHeader>
        <h1>{t('timeline.title')}</h1>
        <p>
          <Link to={`/pessoas/${id}`}>
            <u>{t('timeline.of', { name: person.data.user.name })}</u>
          </Link>
        </p>
      </PageHeader>
      {shirts.data.length ? <Line shirts={shirts.data} sponsors={sponsors} owner={id} /> : <EmptyState>{t('timeline.empty')}</EmptyState>}
    </>
  );
}
