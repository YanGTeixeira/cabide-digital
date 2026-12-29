import { useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import styled from 'styled-components';
import type { Lineup, MatchDetail, MatchMoment, Period, SheetInput, Side } from '@/types';
import * as api from '@/utils/api';
import { splitList } from '@/utils/format';
import { useUser } from '@/contexts/AuthContext';
import { useErrorText, useFeedback } from '@/contexts/FeedbackContext';
import { useT } from '@/contexts/LocaleContext';
import { useTellSheet } from '@/hooks/history';
import { useLeaveGuard } from '@/hooks/useLeaveGuard';
import { useTitle } from '@/hooks/useTitle';
import { Button, ErrorState, Field, IconButton, Input, Loading, PageHeader, Select, Textarea } from '@/components/ui';
import { CloseIcon } from '@/components/icons';
import { PhotoInput } from '@/components/PhotoInput';
import { matchTitle } from '@/components/MatchLine';

const Form = styled.form`
  display: grid;
  gap: 18px;
  max-width: 860px;
  padding: 20px;
  border-radius: var(--radius-lg);
  background: var(--surface);

  h2 {
    margin: 14px 0 0;
    padding-top: 20px;
    border-top: 1px solid var(--line);
  }
  .pair {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 200px), 1fr));
    gap: 16px;
  }
  .teams {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 280px), 1fr));
    gap: 20px 28px;
  }
  .teams > div {
    display: grid;
    align-content: start;
    gap: 14px;
  }
  .teams h3 {
    margin: 0;
    font-size: var(--text-lg);
    font-weight: 750;
  }
  .duo {
    display: grid;
    grid-template-columns: 1fr auto 1fr;
    align-items: center;
    gap: 8px;
  }
  fieldset {
    min-width: 0;
    margin: 0;
    padding: 0;
    border: 0;
  }
  legend {
    margin-bottom: 6px;
    padding: 0;
    font-weight: 600;
  }
  .hint {
    max-width: 68ch;
    margin: 0;
    color: var(--ink-2);
  }
  .photo {
    width: 200px;
  }
  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
  }
  [role='alert'] {
    margin: 0;
    color: var(--danger);
    font-weight: 600;
  }
`;
const Row = styled.div`
  display: grid;
  grid-template-columns: minmax(0, 1.1fr) minmax(0, 1.6fr) 84px minmax(0, 1.1fr) minmax(0, 1fr) 44px;
  gap: 8px;
  margin-bottom: 8px;

  &[data-kind='subs'] {
    grid-template-columns: minmax(0, 1.1fr) minmax(0, 1.4fr) minmax(0, 1.4fr) 84px minmax(0, 1.1fr) 44px;
  }
  @media (max-width: 720px) {
    &,
    &[data-kind='subs'] {
      grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
      margin-bottom: 14px;
      padding-bottom: 14px;
      border-bottom: 1px solid var(--line);
    }
    > :last-child {
      justify-self: end;
    }
  }
`;

const PERIODS: Period[] = ['first', 'second', 'extra1', 'extra2'];
type RowKind = 'goals' | 'cards' | 'subs';
/** Uma linha de gol, cartão ou troca enquanto é digitada; `what` é o tipo do gol ou a cor do cartão. */
interface Line {
  id: number;
  side: Side;
  name: string;
  out: string;
  when: string;
  period: Period | '';
  what: string;
}
let nextId = 0;
const FIRST = { goals: 'goal', cards: 'yellow', subs: '' };
const newLine = (kind: RowKind, side: Side = 'home'): Line => ({ id: nextId++, side, name: '', out: '', when: '', period: '', what: FIRST[kind] });
const timeOf = (m: MatchMoment) => ({ id: nextId++, side: m.side, when: m.minute === null ? '' : `${m.minute}${m.added ? `+${m.added}` : ''}`, period: m.period ?? ('' as const) });

const WHEN = /^(\d{1,3})(?:\s*\+\s*(\d{1,2}))?\s*'?$/;
function momentOf({ side, when, period }: Line): MatchMoment {
  const [, minute, added] = WHEN.exec(when.trim()) ?? [];
  return { side, minute: minute ? Number(minute) : null, added: added ? Number(added) : null, period: period || null };
}

/** "10 Marquinhos (c)", um por linha ou separados por vírgula, como sai no jornal. */
function readPlayers(text: string, bench: boolean): Lineup['players'] {
  return text
    .split(/[\n,;]+/)
    .map((v) => v.trim())
    .filter(Boolean)
    .map((v) => {
      const captain = /\((c|cap\.?|capit[ãa]o?|captain)\)\s*$/i.test(v);
      const [, number = '', name = ''] = /^(\d{1,3})?[\s.)–-]*(.*)$/.exec(v.replace(/\s*\([^)]*\)\s*$/, (m) => (captain ? '' : m))) ?? [];
      return { number, name: name.trim(), bench, captain };
    })
    .filter((p) => p.name);
}
const writePlayers = (lineup: Lineup | undefined, bench: boolean) =>
  (lineup?.players ?? [])
    .filter((p) => p.bench === bench)
    .map((p) => [p.number, p.name, p.captain && '(c)'].filter(Boolean).join(' '))
    .join('\n');
const digits = (n: number | null | undefined) => (n == null ? '' : String(n));
const numberOf = (v: string) => (v.trim() ? Number(v) : null);

function SheetForm({ detail }: { detail: MatchDetail }) {
  const { match, sheet } = detail;
  const { t } = useT();
  const { admin } = useUser();
  const { notify } = useFeedback();
  const errorText = useErrorText();
  const navigate = useNavigate();
  const tell = useTellSheet();
  const [draft, setDraft] = useState(() => ({
    phase: sheet?.phase ?? '',
    time: sheet?.time ?? '',
    crowd: digits(sheet?.crowd),
    paid: digits(sheet?.paid),
    gate: sheet?.gate ?? '',
    referee: sheet?.referee ?? '',
    assistants: sheet?.assistants.join(', ') ?? '',
    extraHome: digits(sheet?.extraHome),
    extraAway: digits(sheet?.extraAway),
    penHome: digits(sheet?.penHome),
    penAway: digits(sheet?.penAway),
    homeCoach: sheet?.home.coach ?? '',
    awayCoach: sheet?.away.coach ?? '',
    homePlayers: writePlayers(sheet?.home, false),
    awayPlayers: writePlayers(sheet?.away, false),
    homeBench: writePlayers(sheet?.home, true),
    awayBench: writePlayers(sheet?.away, true),
    text: sheet?.text ?? '',
    source: sheet?.source ?? '',
    photo: sheet?.photo ?? null,
    goals: sheet?.goals.map((g): Line => ({ ...timeOf(g), name: g.name, out: '', what: g.kind })) ?? [],
    cards: sheet?.cards.map((c): Line => ({ ...timeOf(c), name: c.name, out: '', what: c.color })) ?? [],
    subs: sheet?.subs.map((s): Line => ({ ...timeOf(s), name: s.in, out: s.out, what: '' })) ?? [],
  }));
  const [dirty, setDirty] = useState(false);
  const [uploads, setUploads] = useState(0);
  const [error, setError] = useState('');
  const leaving = useRef(false);
  useLeaveGuard(dirty, leaving);
  const update = (patch: Partial<typeof draft>) => {
    setDraft((d) => ({ ...d, ...patch }));
    setDirty(true);
    setError('');
  };
  type TextKey = { [K in keyof typeof draft]: (typeof draft)[K] extends string ? K : never }[keyof typeof draft];
  const input = (key: TextKey, max: number) => <Input value={draft[key]} maxLength={max} onChange={(e) => update({ [key]: e.target.value })} />;
  const amount = (key: TextKey, max: number, label?: string) => <Input type="number" inputMode="numeric" min={0} max={max} aria-label={label} value={draft[key]} onChange={(e) => update({ [key]: e.target.value })} />;

  const players = { home: [...readPlayers(draft.homePlayers, false), ...readPlayers(draft.homeBench, true)], away: [...readPlayers(draft.awayPlayers, false), ...readPlayers(draft.awayBench, true)] };
  const told = (side: Side) => draft.goals.filter((g) => g.side === side && g.name.trim()).length;
  const uneven = match.homeScore !== null && told('home') + told('away') > 0 && (told('home') !== match.homeScore || told('away') !== match.awayScore);

  function rows(kind: RowKind) {
    const change = (id: number, patch: Partial<Line>) => update({ [kind]: draft[kind].map((r) => (r.id === id ? { ...r, ...patch } : r)) });
    // gol contra quem marca é do outro time
    const names = (r: Line) => `nomes-${kind === 'goals' && r.what === 'own' ? (r.side === 'home' ? 'away' : 'home') : r.side}`;
    return (
      <div>
        {draft[kind].map((r) => (
          <Row key={r.id} data-kind={kind}>
            <Select aria-label={t(kind === 'goals' ? 'sheet.goalFor' : 'sheet.team')} value={r.side} onChange={(e) => change(r.id, { side: e.target.value as Side })}>
              <option value="home">{match.home}</option>
              <option value="away">{match.away}</option>
            </Select>
            {kind === 'subs' && <Input aria-label={t('sheet.whoLeft')} placeholder={t('sheet.whoLeft')} list={names(r)} maxLength={60} value={r.out} onChange={(e) => change(r.id, { out: e.target.value })} />}
            <Input aria-label={t(kind === 'subs' ? 'sheet.whoCame' : 'sheet.player')} placeholder={t(kind === 'subs' ? 'sheet.whoCame' : 'sheet.player')} list={names(r)} maxLength={60} value={r.name} onChange={(e) => change(r.id, { name: e.target.value })} />
            <Input aria-label={t('sheet.minute')} placeholder={t('sheet.minute')} maxLength={7} value={r.when} onChange={(e) => change(r.id, { when: e.target.value })} />
            <Select aria-label={t('sheet.period')} value={r.period} onChange={(e) => change(r.id, { period: e.target.value as Period | '' })}>
              <option value="">{t('sheet.period.whole')}</option>
              {PERIODS.map((p) => (
                <option key={p} value={p}>
                  {t(`sheet.period.${p}`)}
                </option>
              ))}
            </Select>
            {kind === 'goals' && (
              <Select aria-label={t('sheet.goalKind')} value={r.what} onChange={(e) => change(r.id, { what: e.target.value })}>
                {(['goal', 'penalty', 'own'] as const).map((k) => (
                  <option key={k} value={k}>
                    {t(`sheet.goal.${k}`)}
                  </option>
                ))}
              </Select>
            )}
            {kind === 'cards' && (
              <Select aria-label={t('sheet.cardColor')} value={r.what} onChange={(e) => change(r.id, { what: e.target.value })}>
                {(['yellow', 'red'] as const).map((k) => (
                  <option key={k} value={k}>
                    {t(`sheet.card.${k}`)}
                  </option>
                ))}
              </Select>
            )}
            <IconButton type="button" aria-label={t('common.remove')} onClick={() => update({ [kind]: draft[kind].filter((x) => x.id !== r.id) })}>
              <CloseIcon />
            </IconButton>
          </Row>
        ))}
        <Button type="button" onClick={() => update({ [kind]: [...draft[kind], newLine(kind, draft[kind].at(-1)?.side)] })}>
          {t(`sheet.add.${kind}`)}
        </Button>
      </div>
    );
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    const lines = [...draft.goals, ...draft.cards, ...draft.subs];
    if (lines.some((r) => !r.name.trim() && (r.when.trim() || r.out.trim()))) return setError(t('history.needName'));
    if (lines.some((r) => r.when.trim() && !WHEN.test(r.when.trim()))) return setError(t('sheet.badMinute'));
    if ((draft.extraHome === '') !== (draft.extraAway === '') || (draft.penHome === '') !== (draft.penAway === '')) return setError(t('sheet.halfScore'));
    if (draft.source.trim().length < 3) return setError(t('history.needSource'));
    const filled = (kind: RowKind) => draft[kind].filter((r) => r.name.trim());
    const { phase, time, gate, referee, text, source, photo } = draft;
    const body: SheetInput = {
      phase,
      time,
      gate,
      referee,
      text,
      source,
      photo,
      crowd: numberOf(draft.crowd),
      paid: numberOf(draft.paid),
      extraHome: numberOf(draft.extraHome),
      extraAway: numberOf(draft.extraAway),
      penHome: numberOf(draft.penHome),
      penAway: numberOf(draft.penAway),
      assistants: splitList(draft.assistants),
      home: { coach: draft.homeCoach, players: players.home },
      away: { coach: draft.awayCoach, players: players.away },
      goals: filled('goals').map((r) => ({ ...momentOf(r), name: r.name, kind: r.what as SheetInput['goals'][number]['kind'] })),
      cards: filled('cards').map((r) => ({ ...momentOf(r), name: r.name, color: r.what as SheetInput['cards'][number]['color'] })),
      subs: filled('subs').map((r) => ({ ...momentOf(r), out: r.out, in: r.name })),
    };
    try {
      await tell.mutateAsync({ id: match.id, input: body });
    } catch (err) {
      return setError(errorText(err));
    }
    leaving.current = true;
    notify(t(admin ? 'sheet.published' : 'history.sent'));
    navigate(`/jogos/${match.id}`, { replace: true });
  }

  const both = (label: string, home: TextKey, away: TextKey) => (
    <fieldset>
      <legend>{label}</legend>
      <div className="duo">
        {amount(home, 99, `${label}: ${match.home}`)}
        <span aria-hidden>x</span>
        {amount(away, 99, `${label}: ${match.away}`)}
      </div>
    </fieldset>
  );
  return (
    <Form onSubmit={submit} noValidate>
      <p className="hint">{t(admin ? 'sheet.hint' : 'sheet.hintProposal')}</p>
      <div className="teams">
        {(['home', 'away'] as const).map((side) => (
          <div key={side}>
            <h3>{match[side]}</h3>
            <Field label={t('sheet.starters')}>
              <Textarea value={draft[`${side}Players`]} maxLength={1200} rows={11} placeholder={t('sheet.playersPlaceholder')} onChange={(e) => update({ [`${side}Players`]: e.target.value })} />
            </Field>
            <Field label={t('sheet.bench')}>
              <Textarea value={draft[`${side}Bench`]} maxLength={1200} rows={4} style={{ minHeight: 90 }} onChange={(e) => update({ [`${side}Bench`]: e.target.value })} />
            </Field>
            <Field label={t('history.kind.coach')}>{input(`${side}Coach`, 60)}</Field>
            <datalist id={`nomes-${side}`}>
              {[...new Set(players[side].map((p) => p.name))].map((n) => (
                <option key={n} value={n} />
              ))}
            </datalist>
          </div>
        ))}
      </div>
      <p className="hint">{t('sheet.playersHint')}</p>

      <h2>{t('sheet.goals')}</h2>
      <p className="hint">{t('sheet.minuteHint')}</p>
      {rows('goals')}
      {uneven && (
        <p className="hint" role="status">
          {t('sheet.uneven', { score: matchTitle(match), home: told('home'), away: told('away') })}
        </p>
      )}
      <div className="pair">
        {both(t('sheet.extraScore'), 'extraHome', 'extraAway')}
        {both(t('sheet.penScore'), 'penHome', 'penAway')}
      </div>

      <h2>{t('sheet.cards')}</h2>
      {rows('cards')}
      <h2>{t('sheet.subs')}</h2>
      {rows('subs')}

      <h2>{t('sheet.details')}</h2>
      <div className="pair">
        <Field label={t('sheet.phase')}>{input('phase', 80)}</Field>
        <Field label={t('sheet.time')}>
          <Input type="time" value={draft.time} onChange={(e) => update({ time: e.target.value })} />
        </Field>
        <Field label={t('sheet.crowd')}>{amount('crowd', 300000)}</Field>
        <Field label={t('sheet.paid')}>{amount('paid', 300000)}</Field>
        <Field label={t('sheet.gate')}>
          <Input value={draft.gate} maxLength={60} placeholder="Cr$ 43.300,00" onChange={(e) => update({ gate: e.target.value })} />
        </Field>
        <Field label={t('sheet.referee')}>{input('referee', 80)}</Field>
      </div>
      <Field label={t('sheet.assistantsInput')}>{input('assistants', 300)}</Field>
      <Field label={t('sheet.text')}>
        <Textarea value={draft.text} maxLength={3000} style={{ minHeight: 140 }} onChange={(e) => update({ text: e.target.value })} />
      </Field>
      <Field label={t('history.source')}>
        <Input value={draft.source} maxLength={300} placeholder={t('history.sourcePlaceholder')} onChange={(e) => update({ source: e.target.value })} />
      </Field>
      <div className="photo">
        <PhotoInput label={t('history.photo')} hint={t('shirtForm.addPhoto')} value={draft.photo} onUploaded={([image]) => update({ photo: image.url })} onRemove={() => update({ photo: null })} onBusyChange={(delta) => setUploads((n) => n + delta)} />
      </div>
      {error && <p role="alert">{error}</p>}
      <div className="actions">
        <Button $variant="solid" disabled={tell.isPending || uploads > 0}>
          {t(admin ? 'common.save' : 'history.send')}
        </Button>
        <Button type="button" $variant="quiet" onClick={() => navigate(`/jogos/${match.id}`)}>
          {t('common.cancel')}
        </Button>
      </div>
    </Form>
  );
}

export function MatchSheetPage() {
  const { id } = useParams();
  const { t } = useT();
  const query = useQuery({ queryKey: ['match', id], queryFn: () => api.fetchMatch(id!) });
  useTitle(t('sheet.title'));
  if (query.isPending) return <Loading />;
  if (query.isError) return <ErrorState error={query.error} onRetry={query.refetch} />;
  return (
    <>
      <PageHeader>
        <h1>{t('sheet.title')}</h1>
        <p>
          <Link to={`/jogos/${id}`}>
            <u>{matchTitle(query.data.match)}</u>
          </Link>
        </p>
      </PageHeader>
      <SheetForm key={id} detail={query.data} />
    </>
  );
}
