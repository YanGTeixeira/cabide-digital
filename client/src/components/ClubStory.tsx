import { Link } from 'react-router-dom';
import styled from 'styled-components';
import { useMemo, useState } from 'react';
import type { FactTopic, History, HistoryKind, Team } from '@/types';
import * as api from '@/utils/api';
import { slug } from '@/utils/format';
import { useT } from '@/contexts/LocaleContext';
import { useWhen } from '@/hooks/useWhen';
import { Button } from '@/components/ui';
import { ArchiveRow } from '@/components/Archive';
import { MatchLine } from '@/components/MatchLine';
import { Linked, LinkedTitle, MatchNames, Tap } from '@/components/Linked';

export const TOPICS: FactTopic[] = ['summary', 'fullname', 'founded', 'city', 'colors', 'nickname', 'mascot', 'anthem', 'rival'];
type Open = (h: History) => void;

const Section = styled.section`
  margin-top: 56px;
  scroll-margin-top: 80px;

  > h2 {
    margin-bottom: 20px;
  }
`;
const File = styled.dl`
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 230px), 1fr));
  gap: 20px 32px;
  margin: 40px 0 0;

  dt {
    color: var(--ink-2);
    font-size: var(--text-sm);
  }
  dd {
    margin: 2px 0 0;
    font-size: var(--text-md);
    font-weight: 650;
    line-height: 1.35;
  }
  @media (max-width: 560px) {
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
    gap: 18px 16px;
  }
`;
const Decades = styled.ol`
  margin: 0;
  padding: 0;
  list-style: none;

  > li {
    display: grid;
    grid-template-columns: 150px minmax(0, 1fr);
    gap: 12px 32px;
    padding: 24px 0 28px;
    border-top: 2px solid var(--ink);
  }
  h3 {
    margin: 0;
    font-size: var(--text-xl);
    font-weight: 850;
    letter-spacing: -0.03em;
    line-height: 1.1;
    font-variant-numeric: tabular-nums;
  }
  ul {
    display: grid;
    gap: 14px;
    max-width: 68ch;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  ul li {
    display: grid;
    grid-template-columns: 48px minmax(0, 1fr);
    gap: 0 12px;
  }
  li > span {
    color: var(--ink-2);
    font-variant-numeric: tabular-nums;
  }
  b {
    font-weight: 700;
  }
  .won {
    display: block;
  }
  .won span {
    color: var(--ink-2);
    font-variant-numeric: tabular-nums;
  }
  p {
    margin: 4px 0 0;
    color: var(--ink-2);
    line-height: 1.5;
    overflow-wrap: anywhere;
    white-space: pre-line;
  }
  img {
    display: block;
    height: 76px;
    margin-top: 8px;
    object-fit: contain;
  }
  @media (max-width: 720px) {
    > li {
      grid-template-columns: minmax(0, 1fr);
      gap: 16px;
    }
  }
`;
const Cards = styled.ul`
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 300px), 1fr));
  gap: 32px 40px;
  margin: 0;
  padding: 0;
  list-style: none;

  li {
    padding-top: 12px;
    border-top: 1px solid var(--line);
  }
  img {
    display: block;
    width: 100%;
    aspect-ratio: 16 / 10;
    margin-bottom: 12px;
    border-radius: var(--radius-photo);
    object-fit: cover;
  }
  b {
    font-size: var(--text-lg);
    font-weight: 750;
    line-height: 1.2;
  }
  small {
    display: block;
    margin-top: 2px;
    color: var(--ink-2);
    font-size: var(--text-sm);
    font-variant-numeric: tabular-nums;
  }
  p {
    margin: 8px 0 0;
    line-height: 1.5;
    overflow-wrap: anywhere;
    white-space: pre-line;
  }
`;
const Chips = styled.ul`
  display: flex;
  flex-wrap: wrap;
  gap: 4px 20px;
  margin: 0;
  padding: 0;
  list-style: none;

  a {
    display: inline-block;
    padding: 8px 0;
    text-decoration: underline;
    text-underline-offset: 3px;
  }
`;

/** A fonte, com o endereço clicável quando há um. */
export const Source = ({ item }: { item: History }) => <SourceText source={item.source} />;
export function SourceText({ source }: { source: string }) {
  const { t } = useT();
  return (
    <>
      {t('crests.sourceValue', { source })
        .split(/(https?:\/\/[^\s,;()]*[^\s,;().])/)
        .map((part, i) => {
          if (i % 2 === 0) return part;
          const host = part.replace(/^https?:\/\/(www\.)?/, '').split('/')[0];
          return (
            <a key={i} href={part} target="_blank" rel="noreferrer nofollow">
              <u>{host}</u>
            </a>
          );
        })}
    </>
  );
}

export function ClubFile({ facts, onOpen }: { facts: History[]; onOpen: Open }) {
  const { t } = useT();
  if (!facts.some((f) => f.topic !== 'summary')) return null;
  return (
    <File aria-label={t('team.file')}>
      {TOPICS.filter((topic) => topic !== 'summary').map((topic) => {
        const mine = facts.filter((f) => f.topic === topic);
        return (
          mine.length > 0 && (
            <div key={topic}>
              <dt>{t(`history.topic.${topic}`)}</dt>
              {mine.map((f) => (
                <dd key={f.id}>
                  <LinkedTitle text={f.name} mentions={f.mentions} onOpen={() => onOpen(f)} />
                </dd>
              ))}
            </div>
          )
        );
      })}
    </File>
  );
}

const Story = styled.ol`
  margin: 0;
  padding: 0;
  list-style: none;

  li {
    display: grid;
    grid-template-columns: 150px minmax(0, 1fr) 260px;
    gap: 8px 32px;
    padding: 24px 0 32px;
    border-top: 1px solid var(--line);
  }
  .years {
    color: var(--ink-2);
    font-size: var(--text-md);
    font-variant-numeric: tabular-nums;
  }
  h3 {
    margin: 0 0 12px;
    font-size: var(--text-xl);
    font-weight: 750;
    line-height: 1.2;
    text-wrap: balance;
  }
  p {
    max-width: 66ch;
    margin: 0 0 12px;
    line-height: 1.65;
    overflow-wrap: anywhere;
  }
  small {
    display: block;
    max-width: 66ch;
    color: var(--ink-2);
    font-size: var(--text-sm);
    overflow-wrap: anywhere;
  }
  img {
    display: block;
    width: 100%;
    max-height: 340px;
    border-radius: var(--radius-photo);
    object-fit: cover;
    object-position: top;
  }
  @media (max-width: 900px) {
    li {
      grid-template-columns: minmax(0, 1fr);
    }
    img {
      max-height: 280px;
    }
  }
`;
const FIRST = 3;
/** A história do clube para ler do começo ao fim. */
export function Chapters({ chapters, onOpen }: { chapters: History[]; onOpen: Open }) {
  const { t } = useT();
  const when = useWhen();
  const [all, setAll] = useState(false);
  if (!chapters.length) return null;
  return (
    <Section id="historia">
      <h2>{t('team.story')}</h2>
      <Story>
        {(all ? chapters : chapters.slice(0, FIRST)).map((c) => (
          <li key={c.id}>
            <span className="years">{when(c)}</span>
            <div>
              <h3>
                <LinkedTitle text={c.name} mentions={c.mentions} onOpen={() => onOpen(c)} />
              </h3>
              {c.text.split(/\n+/).map((p, i) => (
                <p key={i}>
                  <Linked text={p} mentions={c.mentions} />
                </p>
              ))}
              <small>
                <Source item={c} />
              </small>
            </div>
            {c.photo && <img src={api.mediaUrl(c.photo)} alt="" loading="lazy" />}
          </li>
        ))}
      </Story>
      {!all && chapters.length > FIRST && <Button onClick={() => setAll(true)}>{t('team.storyAll')}</Button>}
    </Section>
  );
}

/** As taças que entram na linha do tempo; as municipais e amistosas ficam só na sala. */
const BIG = ['national', 'regional', 'state'];

type Game = Team['matches'][number] & { kind: 'game'; year: number; decade: false };
type Told = History | Game;
const dayOf = (e: Told) => (e.kind === 'game' || e.kind === 'archive' ? e.date : '');

export function Timeline({ team, onOpen }: { team: Team; onOpen: Open }) {
  const { t } = useT();
  const decades = useMemo(() => {
    const map = new Map<number, { won: Map<string, History[]>; events: Told[] }>();
    const at = (h: { year: number | null }) => {
      const key = Math.floor(h.year! / 10) * 10;
      if (!map.has(key)) map.set(key, { won: new Map(), events: [] });
      return map.get(key)!;
    };
    for (const h of team.trophies) {
      if (!BIG.includes(h.level!)) continue;
      const { won } = at(h);
      won.set(slug(h.name), [...(won.get(slug(h.name)) ?? []), h]);
    }
    for (const h of [...team.facts.filter((f) => f.topic === 'founded'), ...team.stadiums, ...team.crests, ...team.moments]) if (h.year) at(h).events.push(h);
    // o jogo de um momento já está contado nele
    const told = new Set(team.moments.map((h) => h.match));
    for (const m of team.matches) if (!told.has(m.id)) at({ year: Number(m.date.slice(0, 4)) }).events.push({ ...m, kind: 'game', year: Number(m.date.slice(0, 4)), decade: false });
    // a peça de um jogo já contado aparece junto dele
    const placed = new Set([...told, ...team.matches.map((m) => m.id)]);
    for (const h of team.archive) if (h.medium !== 'edition' && (!h.match || !placed.has(h.match))) at(h).events.push(h);
    for (const { events } of map.values()) events.sort((a, b) => Number(b.decade) - Number(a.decade) || a.year! - b.year! || dayOf(a).localeCompare(dayOf(b)));
    return [...map].sort(([a], [b]) => a - b);
  }, [team]);
  // só taça já está contada na sala de troféus
  if (!decades.some(([, d]) => d.events.length)) return null;
  const title = (h: History) => (h.kind === 'fact' ? t('history.topic.founded') : h.kind === 'crest' ? t('team.timelineCrest') : h.kind === 'stadium' ? t('team.timelineStadium', { name: h.name }) : h.name);
  const about = (match: string | null) => (match ? team.archive.filter((h) => h.match === match) : []);
  return (
    <Section id="tempo">
      <h2>{t('team.timeline')}</h2>
      <Decades>
        {decades.map(([decade, { won, events }]) => (
          <li key={decade}>
            <h3>{t('crests.decade', { year: decade })}</h3>
            <ul>
              {[...won.values()].map((list) => (
                <li key={list[0].id} className="won">
                  <b>{list[0].name}</b>{' '}
                  <span>
                    {list.map((h, i) => (
                      <span key={h.id}>
                        {i > 0 && ', '}
                        <Tap onClick={() => onOpen(h)}>{h.year}</Tap>
                      </span>
                    ))}
                  </span>
                </li>
              ))}
              {events.map((h) => h.kind === 'game' ? (
                <li key={h.id}>
                  <span>{h.year}</span>
                  <div>
                    <b>
                      <MatchNames match={h} self={team.slug} />
                    </b>
                    {(h.competition || h.phase) && <p>{[h.competition, h.phase].filter(Boolean).join(', ')}</p>}
                    <ArchiveRow pieces={about(h.id)} onOpen={onOpen} />
                  </div>
                </li>
              ) : (
                <li key={h.id}>
                  <span>{h.decade ? '' : h.year}</span>
                  <div>
                    <b>
                      <LinkedTitle text={title(h)} mentions={h.mentions} onOpen={() => onOpen(h)} />
                    </b>
                    {(h.kind === 'moment' || h.kind === 'fact') && h.text && (
                      <p>
                        <Linked text={h.text} mentions={h.mentions} />
                      </p>
                    )}
                    {h.kind === 'moment' && <GameOf item={h} team={team} />}
                    {h.kind === 'moment' && <ArchiveRow pieces={about(h.match)} onOpen={onOpen} />}
                    {h.kind === 'archive' && h.outlet && <p>{h.outlet}</p>}
                    {h.kind !== 'fact' && h.thumb && <img src={api.mediaUrl(h.thumb)} alt="" loading="lazy" />}
                  </div>
                </li>
              ))}
            </ul>
          </li>
        ))}
      </Decades>
    </Section>
  );
}

function CardList({ id, title, list, onOpen }: { id: string; title: string; list: History[]; onOpen: Open }) {
  const when = useWhen();
  if (!list.length) return null;
  return (
    <Section id={id}>
      <h2>{title}</h2>
      <Cards>
        {list.map((h) => (
          <li key={h.id}>
            {h.photo && <img src={api.mediaUrl(h.photo)} alt="" loading="lazy" />}
            <b>
              <LinkedTitle text={h.name} mentions={h.mentions} onOpen={() => onOpen(h)} />
            </b>
            <small>{when(h)}</small>
            {h.text && (
              <p>
                <Linked text={h.text} mentions={h.mentions} />
              </p>
            )}
          </li>
        ))}
      </Cards>
    </Section>
  );
}

export function Coaches({ coaches, onOpen }: { coaches: History[]; onOpen: Open }) {
  const { t } = useT();
  return <CardList id="tecnicos" title={t('team.coaches')} list={coaches} onOpen={onOpen} />;
}
/** O jogo ligado a uma taça ou a um momento. */
export function GameOf({ item, team }: { item: History; team: Team }) {
  const { t } = useT();
  const game = team.matches.find((m) => m.id === item.match);
  if (!game) return null;
  return (
    <p>
      {t('sheet.theMatch')}{' '}
      <MatchNames match={game} self={team.slug} />
    </p>
  );
}

const Games = styled.ul`
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 340px), 1fr));
  gap: 0 40px;
  margin: 0 0 20px;
  padding: 0;
  list-style: none;

  li {
    padding: 14px 0;
    border-top: 1px solid var(--line);
    overflow-wrap: anywhere;
  }
  a:hover {
    text-decoration: underline;
  }
`;
const SHOWN = 12;
export function HistoricMatches({ matches, team }: { matches: Team['matches']; team: string }) {
  const { t } = useT();
  const [all, setAll] = useState(false);
  if (!matches.length) return null;
  return (
    <Section id="jogos">
      <h2>{t('team.matches')}</h2>
      <Games>
        {(all ? matches : matches.slice(0, SHOWN)).map((m) => (
          <li key={m.id}>
            <MatchLine match={m} linked={team} />
          </li>
        ))}
      </Games>
      {!all && matches.length > SHOWN && <Button onClick={() => setAll(true)}>{t('team.allMatches', { n: matches.length })}</Button>}
    </Section>
  );
}

/** O que a página ainda não tem, cada um levando direto para o formulário certo. */
export function Missing({ team }: { team: Team }) {
  const { t } = useT();
  const kinds = ([['chapter', team.chapters], ['match', team.matches], ['archive', team.archive.filter((h) => h.medium !== 'edition')], ['moment', team.moments], ['stadium', team.stadiums], ['coach', team.coaches]] as [HistoryKind, unknown[]][]).filter(([, list]) => !list.length).map(([k]) => ({ key: k, label: t(`history.kind.${k}`), to: `tipo=${k}` }));
  const topics = TOPICS.filter((k) => !team.facts.some((f) => f.topic === k)).map((k) => ({ key: k, label: t(`history.topic.${k}`), to: `tipo=fact&dado=${k}` }));
  const all = [...topics, ...kinds];
  if (!all.length) return null;
  return (
    <Section id="falta">
      <h2>{t('team.missing')}</h2>
      <Chips>
        {all.map((m) => (
          <li key={m.key}>
            <Link to={`/times/${team.slug}/contar?${m.to}`}>{m.label}</Link>
          </li>
        ))}
      </Chips>
    </Section>
  );
}
