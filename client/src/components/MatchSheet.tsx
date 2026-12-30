import { Fragment } from 'react';
import { Link } from 'react-router-dom';
import styled from 'styled-components';
import type { Goal, Lineup, Match, MatchMoment, MatchSide, Sheet, Side } from '@/types';
import * as api from '@/utils/api';
import { slug } from '@/utils/format';
import { useT } from '@/contexts/LocaleContext';
import { SourceText } from '@/components/ClubStory';
import { Linked, mentionsOf } from '@/components/Linked';

const SIDES: Side[] = ['home', 'away'];
const OTHER = { home: 'away', away: 'home' } as const;
const START = { first: 0, second: 45, extra1: 90, extra2: 105 };

/** Do primeiro ao último lance; o que não tem hora fica no fim, na ordem em que foi contado. */
export function inOrder<T extends MatchMoment>(rows: T[]): T[] {
  const at = (m: MatchMoment) => {
    const start = m.period ? START[m.period] : 0;
    if (m.minute === null) return m.period ? start + 44.9 : 999;
    return start + m.minute + (m.added ?? 0) / 100;
  };
  return [...rows].sort((a, b) => at(a) - at(b));
}

/** Quem fez mais de um aparece uma vez só; gol contra não se mistura. */
function scorers(goals: Goal[]): Goal[][] {
  const map = new Map<string, Goal[]>();
  for (const g of goals) {
    const key = `${g.kind === 'own'}|${slug(g.name)}`;
    map.set(key, [...(map.get(key) ?? []), g]);
  }
  return [...map.values()];
}

/** "36' do 2º tempo", "90+6'", "no 2º tempo" ou nada. */
export function useMinute() {
  const { t } = useT();
  return ({ minute, added, period }: MatchMoment) => {
    if (minute === null) return period ? t(`sheet.during.${period}`) : '';
    return [`${minute}${added ? `+${added}` : ''}'`, period && t(`sheet.period.${period}`)].filter(Boolean).join(' ');
  };
}

/** O placar cresce com o espaço que tem, e não com a tela: nas propostas, dois ficam lado a lado. */
const Fit = styled.div`
  container-type: inline-size;
  width: 100%;
`;
const Board = styled.div`
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
  align-items: center;
  gap: 8px clamp(12px, 4cqw, 40px);
  width: 100%;

  .team {
    display: grid;
    justify-items: center;
    align-content: start;
    gap: 10px;
    overflow-wrap: anywhere;
    font-size: clamp(1rem, 3.4cqw, 1.75rem);
    font-weight: 800;
    letter-spacing: -0.02em;
    line-height: 1.1;
    text-align: center;
  }
  .team img {
    height: clamp(56px, 13cqw, 112px);
    max-width: 100%;
    object-fit: contain;
  }
  .score {
    font-size: clamp(2.25rem, 10cqw, 5rem);
    font-weight: 850;
    letter-spacing: -0.04em;
    line-height: 1;
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }
  .extra {
    grid-column: 1 / -1;
    margin: 0;
    color: var(--ink-2);
    text-align: center;
  }
  ul {
    display: grid;
    align-content: start;
    align-self: start;
    gap: 4px;
    margin: 12px 0 0;
    padding: 0;
    list-style: none;
    line-height: 1.35;
    overflow-wrap: anywhere;
  }
  ul:first-of-type {
    grid-column: 1;
    text-align: right;
  }
  ul:last-of-type {
    grid-column: 3;
  }
  li span {
    color: var(--ink-2);
    font-size: var(--text-sm);
    font-variant-numeric: tabular-nums;
  }
`;

type Pages = Partial<Record<Side, MatchSide>>;

function Player({ name, page }: { name: string; page?: MatchSide }) {
  const key = slug(name);
  if (!page?.players.includes(key)) return <>{name}</>;
  return (
    <Link to={`/jogadores/${key}`}>
      <u>{name}</u>
    </Link>
  );
}

/** Placar com os escudos da época e, embaixo, quem marcou de cada lado. */
export function Scoreboard({ match, sheet, pages = {} }: { match: Match; sheet: Sheet | null; pages?: Pages }) {
  const { t } = useT();
  const minute = useMinute();
  const goals = inOrder(sheet?.goals ?? []);
  const crests = !!(pages.home?.crest || pages.away?.crest);
  const team = (side: Side) => {
    const page = pages[side];
    return (
      <div className="team">
        {page?.crest ? <img src={api.mediaUrl(page.crest)} alt="" /> : crests && <span aria-hidden style={{ height: 'clamp(56px, 13cqw, 112px)' }} />}
        {page?.hasPage ? <Link to={`/times/${page.slug}`}>{match[side]}</Link> : <span>{match[side]}</span>}
      </div>
    );
  };
  const extra = [
    sheet?.penHome != null && t('sheet.wonOnPens', { home: sheet.penHome, away: sheet.penAway! }),
    sheet?.extraHome != null && t('sheet.inExtra', { home: sheet.extraHome, away: sheet.extraAway! }),
  ].filter(Boolean);
  return (
    <Fit>
      <Board>
        {team('home')}
        <div className="score">{match.homeScore === null ? 'x' : `${match.homeScore} x ${match.awayScore}`}</div>
        {team('away')}
        {extra.length > 0 && <p className="extra">{extra.join(', ')}</p>}
        {goals.length > 0 &&
          SIDES.map((side) => (
            <ul key={side} aria-label={t('sheet.goalsOf', { team: match[side] })}>
              {scorers(goals.filter((g) => g.side === side)).map((list) => {
                const [{ name, kind }] = list;
                const times = new Map<string, number>();
                for (const g of list) {
                  const time = [minute(g), g.kind === 'penalty' && `(${t('sheet.goal.penalty').toLowerCase()})`].filter(Boolean).join(' ');
                  times.set(time, (times.get(time) ?? 0) + 1);
                }
                // sem os minutos, vale quantos foram: "2 no 1º tempo", "5 gols"
                const told = [...times].map(([time, n]) => (n > 1 ? (time ? `${n} ${time}` : t('sheet.nGoals', { n })) : time));
                return (
                  <li key={`${kind}${name}`}>
                    <Player name={name} page={pages[kind === 'own' ? OTHER[side] : side]} />{' '}
                    <span>{[...told, kind === 'own' && t('sheet.goal.own').toLowerCase()].filter(Boolean).join(', ')}</span>
                  </li>
                );
              })}
            </ul>
          ))}
      </Board>
    </Fit>
  );
}

const Body = styled.div`
  .story {
    max-width: 68ch;
    margin: 0 0 32px;
    line-height: 1.6;
    overflow-wrap: anywhere;
    white-space: pre-line;
  }
  > img {
    display: block;
    max-width: 100%;
    max-height: 460px;
    margin: 0 0 32px;
    border-radius: var(--radius-photo);
  }
  .facts {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(min(100%, 145px), 1fr));
    gap: 18px 32px;
    margin: 0 0 40px;
  }
  dt {
    color: var(--ink-2);
    font-size: var(--text-sm);
  }
  dd {
    margin: 2px 0 0;
    font-weight: 650;
    line-height: 1.35;
    overflow-wrap: anywhere;
  }
  .teams {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 280px), 1fr));
    gap: 36px 56px;
  }
  h3 {
    margin: 0 0 8px;
    padding-bottom: 10px;
    border-bottom: 2px solid var(--ink);
    font-size: var(--text-lg);
    font-weight: 800;
  }
  h4 {
    margin: 20px 0 4px;
    color: var(--ink-2);
    font-size: var(--text-sm);
    font-weight: 600;
  }
  ol {
    margin: 0;
    padding: 0;
    list-style: none;
  }
  ol li {
    display: grid;
    grid-template-columns: 28px minmax(0, 1fr) auto;
    align-items: baseline;
    gap: 0 8px;
    padding: 7px 0;
    border-bottom: 1px solid var(--line);
    overflow-wrap: anywhere;
  }
  ol li > span {
    color: var(--ink-2);
    font-size: var(--text-sm);
    font-variant-numeric: tabular-nums;
  }
  .bare li {
    grid-template-columns: minmax(0, 1fr) auto;
  }
  ol small {
    display: block;
    color: var(--ink-2);
    font-size: var(--text-sm);
  }
  .coach {
    margin: 14px 0 0;
  }
  .coach span {
    color: var(--ink-2);
  }
`;
const CardMark = styled.i<{ $red: boolean }>`
  display: inline-block;
  width: 10px;
  height: 14px;
  margin: 0 4px 0 8px;
  border-radius: 2px;
  background: ${({ $red }) => ($red ? '#d3202f' : '#f2c318')};
  box-shadow: 0 0 0 1px rgba(0, 0, 0, 0.25);
  vertical-align: -2px;
`;

function Team({ side, name, lineup, sheet, page }: { side: Side; name: string; lineup: Lineup; sheet: Sheet; page?: MatchSide }) {
  const { t } = useT();
  const minute = useMinute();
  const subs = sheet.subs.filter((s) => s.side === side);
  const cards = inOrder(sheet.cards.filter((c) => c.side === side));
  const listed = new Set(lineup.players.map((p) => slug(p.name)));
  // quem entrou ou levou cartão e não foi escalado na lista também aparece
  const late = [...new Map([...subs.map((s) => s.in), ...cards.map((c) => c.name)].filter((n) => slug(n) !== slug(lineup.coach) && !listed.has(slug(n))).map((n) => [slug(n), n])).values()];
  const bench = [...lineup.players.filter((p) => p.bench), ...late.map((n) => ({ number: '', name: n, bench: true, captain: false }))];
  const starters = lineup.players.filter((p) => !p.bench);
  if (!starters.length && !bench.length && !lineup.coach) return null;
  const marks = (person: string) =>
    cards
      .filter((c) => slug(c.name) === slug(person))
      .map((c, i) => (
        <Fragment key={i}>
          <CardMark $red={c.color === 'red'} role="img" aria-label={t(`sheet.card.${c.color}`)} title={t(`sheet.card.${c.color}`)} />
          {minute(c)}
        </Fragment>
      ));
  const list = (players: Lineup['players']) => (
    <ol className={players.some((p) => p.number) ? undefined : 'bare'}>
      {players.map((p, i) => {
        const [came, left] = [subs.find((s) => slug(s.in) === slug(p.name)), subs.find((s) => slug(s.out) === slug(p.name))];
        const moves = [
          came && [came.out ? t('sheet.cameFor', { name: came.out }) : t('sheet.came'), minute(came)].filter(Boolean).join(', '),
          left && [t('sheet.left'), minute(left)].filter(Boolean).join(', '),
        ].filter(Boolean);
        return (
          <li key={i}>
            {players.some((q) => q.number) && <span>{p.number}</span>}
            <div>
              <Player name={p.name} page={page} />
              {p.captain && ` (${t('sheet.captain').toLowerCase()})`}
              {moves.map((m) => (
                <small key={m as string}>{m}</small>
              ))}
            </div>
            <span>{marks(p.name)}</span>
          </li>
        );
      })}
    </ol>
  );
  return (
    <section>
      <h3>{name}</h3>
      {starters.length > 0 && list(starters)}
      {bench.length > 0 && (
        <>
          <h4>{t('sheet.bench')}</h4>
          {list(bench)}
        </>
      )}
      {lineup.coach && (
        <p className="coach">
          <span>{t('history.kind.coach')}:</span> {lineup.coach}
          {marks(lineup.coach)}
        </p>
      )}
    </section>
  );
}

const PARTS = [
  ['phase', 'phase'],
  ['time', 'time'],
  ['crowd', 'crowd'],
  ['paid', 'paid'],
  ['gate', 'gate'],
  ['referee', 'referee'],
  ['assistants', 'assistants'],
  ['extraHome', 'extraScore'],
  ['extraAway', 'extraScore'],
  ['penHome', 'penScore'],
  ['penAway', 'penScore'],
  ['goals', 'goals'],
  ['cards', 'cards'],
  ['subs', 'subs'],
  ['text', 'text'],
] as const;
// a lista também fixa a ordem dos campos, que muda conforme de onde a súmula veio
const FIELDS = ['side', 'minute', 'added', 'period', 'name', 'kind', 'color', 'out', 'in', 'coach', 'players', 'number', 'bench', 'captain'];
/** O que é diferente entre duas súmulas, para quem confere não ter de comparar linha por linha. */
export function useSheetChanges() {
  const { t } = useT();
  return (match: Match, before: Sheet, after: Sheet) => {
    const changed = (key: keyof Sheet) => JSON.stringify(before[key], FIELDS) !== JSON.stringify(after[key], FIELDS);
    const labels = [...SIDES.filter(changed).map((side) => t('sheet.lineupOf', { team: match[side] })), ...PARTS.filter(([key]) => changed(key)).map(([, label]) => t(`sheet.${label}`))];
    if (changed('source')) labels.push(t('history.source'));
    if (changed('photo')) labels.push(t('history.photo'));
    return [...new Set(labels)];
  };
}

/** A súmula: o texto, os dados da partida e as escalações. Mostra só o que alguém contou. */
export function MatchSheet({ match, sheet, pages = {} }: { match: Match; sheet: Sheet; pages?: Pages }) {
  const { t, locale } = useT();
  const number = (n: number | null) => (n === null ? '' : n.toLocaleString(locale));
  const facts = [
    [t('sheet.phase'), sheet.phase],
    [t('sheet.time'), sheet.time],
    [t('sheet.crowd'), number(sheet.crowd)],
    [t('sheet.paid'), number(sheet.paid)],
    [t('sheet.gate'), sheet.gate],
    [t('sheet.referee'), sheet.referee],
    [t('sheet.assistants'), sheet.assistants.join(', ')],
  ].filter(([, value]) => value);
  return (
    <Body>
      {sheet.photo && <img src={api.mediaUrl(sheet.photo)} alt="" />}
      {sheet.text && <p className="story">
          <Linked text={sheet.text} mentions={mentionsOf(match)} />
        </p>}
      {facts.length > 0 && (
        <dl className="facts">
          {facts.map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      )}
      <div className="teams">
        {SIDES.map((side) => (
          <Team key={side} side={side} name={match[side]} lineup={sheet[side]} sheet={sheet} page={pages[side]} />
        ))}
      </div>
      <p style={{ margin: '28px 0 0', color: 'var(--ink-2)', fontSize: 'var(--text-sm)', overflowWrap: 'anywhere' }}>
        <SourceText source={sheet.source} />
      </p>
    </Body>
  );
}
