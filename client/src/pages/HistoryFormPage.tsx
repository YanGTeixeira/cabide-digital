import { lazy, Suspense, useMemo, useRef, useState, type FormEvent } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import styled from 'styled-components';
import { useQuery } from '@tanstack/react-query';
import type { FactTopic, History, HistoryInput, HistoryKind, Match, Medium, Team, TrophyLevel, Work } from '@/types';
import * as api from '@/utils/api';
import { useUser } from '@/contexts/AuthContext';
import { useErrorText, useFeedback } from '@/contexts/FeedbackContext';
import { useT } from '@/contexts/LocaleContext';
import { useTeam, useTellHistory } from '@/hooks/history';
import { useLeaveGuard } from '@/hooks/useLeaveGuard';
import { useTitle } from '@/hooks/useTitle';
import { Button, ErrorState, Field, FilterBar, FilterButton, Input, Loading, PageHeader, Select, Textarea } from '@/components/ui';
import { PartialDateInput } from '@/components/PartialDateInput';
import { PhotoInput } from '@/components/PhotoInput';
import { LEVELS } from '@/components/TrophyRoom';
import { MatchForm } from '@/components/MatchForm';
import { matchTitle } from '@/components/MatchLine';
import { TOPICS } from '@/components/ClubStory';

const KINDS: HistoryKind[] = ['trophy', 'idol', 'crest', 'moment', 'stadium', 'coach', 'fact', 'match', 'archive', 'chapter'];
const MEDIA: Medium[] = ['newspaper', 'photo', 'document', 'edition'];
const FrontPage = lazy(() => import('@/components/FrontPage'));

/** O jornal sai no dia seguinte ao do jogo. */
const nextDay = (iso: string) => (iso.length < 10 ? iso : new Date(Date.parse(iso) + 86_400_000).toISOString().slice(0, 10));
/** Lei 9.610, arts. 43 e 44: sem assinatura, e nas fotos, o direito dura 70 anos a contar do 1º de janeiro seguinte. */
const FREE_UNTIL = new Date().getFullYear() - 71;
const STAYS: HistoryKind[] = ['idol', 'coach', 'stadium'];
const LASTS: HistoryKind[] = [...STAYS, 'chapter'];
const Form = styled.form`
  display: grid;
  gap: 18px;
  max-width: 720px;
  padding: 20px;
  border-radius: var(--radius-lg);
  background: var(--surface);

  [role='group'] {
    flex-wrap: wrap;
  }
  .pair {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 200px), 1fr));
    gap: 16px;
  }
  .photo {
    width: 170px;
  }
  .photo[data-whole] img {
    padding: 12px;
    object-fit: contain;
  }
  .works {
    display: grid;
    gap: 14px;
    margin: 0;
    padding: 0;
    border: 0;
  }
  .works legend {
    margin-bottom: 6px;
    font-weight: 650;
  }
  .work {
    display: grid;
    gap: 12px;
    padding-top: 14px;
    border-top: 1px solid var(--line);
  }
  .work .line {
    display: grid;
    grid-template-columns: 110px minmax(0, 1fr);
    gap: 12px;
  }
  .works button {
    justify-self: start;
  }
  .check,
  .actions {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 10px;
  }
  .hint {
    margin: 0;
    color: var(--ink-2);
  }
  [role='alert'] {
    margin: 0;
    color: var(--danger);
    font-weight: 600;
  }
`;

type WorkDraft = Omit<Work, 'year'> & { year: string };
/** O que mudou no estádio, uma linha por obra. */
function WorksField({ works, onChange }: { works: WorkDraft[]; onChange: (works: WorkDraft[]) => void }) {
  const { t } = useT();
  const change = (i: number, patch: Partial<WorkDraft>) => onChange(works.map((w, k) => (k === i ? { ...w, ...patch } : w)));
  return (
    <fieldset className="works">
      <legend>{t('stadium.works')}</legend>
      <p className="hint">{t('stadium.worksHint')}</p>
      {works.map((w, i) => (
        <div key={i} className="work">
          <div className="line">
            <Field label={t('stadium.year')}>
              <Input type="number" inputMode="numeric" value={w.year} onChange={(e) => change(i, { year: e.target.value })} />
            </Field>
            <Field label={t('stadium.workTitle')}>
              <Input value={w.title} maxLength={80} onChange={(e) => change(i, { title: e.target.value })} />
            </Field>
          </div>
          <Field label={t('crests.text')}>
            <Textarea value={w.text} maxLength={1000} onChange={(e) => change(i, { text: e.target.value })} />
          </Field>
          <Field label={t('history.source')}>
            <Input value={w.source} maxLength={300} onChange={(e) => change(i, { source: e.target.value })} />
          </Field>
          <Button type="button" $variant="quiet" onClick={() => onChange(works.filter((_, k) => k !== i))}>
            {t('common.remove')}
          </Button>
        </div>
      ))}
      {works.length < 30 && (
        <Button type="button" onClick={() => onChange([...works, { year: '', title: '', text: '', source: '' }])}>
          {t('stadium.addWork')}
        </Button>
      )}
    </fieldset>
  );
}

function HistoryForm({ team, item, start, about, game }: { team: Team; item?: History; start: HistoryKind; about: FactTopic; game?: Match }) {
  const { t } = useT();
  const { admin } = useUser();
  const { notify } = useFeedback();
  const errorText = useErrorText();
  const navigate = useNavigate();
  const tell = useTellHistory();
  const [draft, setDraft] = useState(() => ({
    kind: item?.kind ?? start,
    topic: item?.topic ?? about,
    name: item?.name ?? '',
    medium: item?.medium ?? ('newspaper' as Medium),
    date: item?.date ?? '',
    outlet: item?.outlet ?? '',
    deck: item?.deck ?? '',
    aside: item?.aside ?? '',
    year: item?.year ? String(item.year) : '',
    until: item?.until ? String(item.until) : '',
    decade: item?.decade ?? false,
    level: item?.level ?? ('state' as TrophyLevel),
    number: item?.number ?? '',
    text: item?.text ?? '',
    source: item?.source ?? '',
    works: (item?.works ?? []).map((w): WorkDraft => ({ ...w, year: String(w.year) })),
    photo: item?.photo ?? null,
    match: item?.match ?? game?.id ?? null,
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
  const known = useMemo(() => new Map(team.trophies.map((h) => [h.name, h.level!])), [team]);
  const { kind, topic } = draft;
  // o resumo não tem nome: ele é só o texto
  const summary = kind === 'fact' && topic === 'summary';
  const archive = kind === 'archive';
  const cover = archive && draft.medium === 'edition';
  const chosen = useQuery({ queryKey: ['match', draft.match], queryFn: () => api.fetchMatch(draft.match!), enabled: cover && !!draft.match }).data;
  const date = cover ? (chosen ? nextDay(chosen.match.date) : '') : draft.date;
  const hasYear = !archive && (kind !== 'fact' || topic === 'founded');
  const nameLabel = kind === 'fact' ? t(`history.topic.${topic}`) : kind === 'crest' || kind === 'match' ? '' : t(({ trophy: 'history.competition', idol: 'history.idol', moment: 'history.happened', stadium: 'history.stadium', coach: 'history.coach', archive: 'archive.headline', chapter: 'history.chapter' } as const)[kind]);
  const yearLabel = t(({ trophy: 'history.year', idol: 'history.from', coach: 'history.from', crest: 'crests.year', stadium: 'history.home', moment: 'history.when', fact: 'history.when', match: 'history.when', archive: 'history.when', chapter: 'history.starts' } as const)[kind]);

  // a decisão de um título às vezes fica para o ano seguinte
  const year = Number(archive ? draft.date.slice(0, 4) : draft.year);
  const all = game && !team.matches.some((m) => m.id === game.id) ? [game, ...team.matches] : team.matches;
  const games = ['trophy', 'moment', 'archive'].includes(kind) ? all.filter((m) => cover || m.id === draft.match || [year, year + 1].includes(Number(m.date.slice(0, 4)))) : [];

  async function submit(e: FormEvent) {
    e.preventDefault();
    const [year, until] = [draft.year, draft.until].map((v) => (v ? Number(v) : null));
    const wrong = (y: number | null) => y !== null && !(y >= 1860 && y <= 2100);
    if (kind === 'crest' && !draft.photo) return setError(t('crests.needPhoto'));
    if (kind !== 'crest' && !summary && !draft.name.trim()) return setError(t('history.needName'));
    if (cover && !chosen) return setError(t('archive.needMatch'));
    if (archive && !/^\d{4}(-\d{2}){0,2}$/.test(date)) return setError(t('archive.needDate'));
    if (cover && !draft.text.trim()) return setError(t('archive.needText'));
    if (archive && !draft.photo && !draft.text.trim()) return setError(t('archive.needImage'));
    if (summary && !draft.text.trim()) return setError(t('history.needSummary'));
    if (kind === 'chapter' && !draft.text.trim()) return setError(t('history.needChapter'));
    if (wrong(year) || wrong(until) || (hasYear && !STAYS.includes(kind) && !year) || (until && (!year || until < year))) return setError(t('wishes.badYear'));
    // linha deixada em branco não conta
    const works = kind === 'stadium' ? draft.works.filter((w) => w.year || w.title.trim() || w.text.trim()).map((w) => ({ ...w, year: Number(w.year) })) : [];
    if (works.some((w) => !w.title.trim() || wrong(w.year))) return setError(t('stadium.needWork'));
    if (draft.source.trim().length < 3) return setError(t('history.needSource'));
    // mudou de tipo no meio: o que é só do acervo não vai junto
    const own = archive ? { date } : { medium: null, date: '', outlet: '', deck: '', aside: '' };
    const input: HistoryInput = { ...draft, ...own, ...(summary && { name: 'Resumo' }), works, team: team.name, topic: kind === 'fact' ? topic : null, year: hasYear ? year : null, until: LASTS.includes(kind) ? until : null, replaces: item?.id ?? null };
    try {
      await tell.mutateAsync(input);
    } catch (err) {
      return setError(errorText(err));
    }
    leaving.current = true;
    notify(t(admin ? 'history.published' : 'history.sent'));
    navigate(`/times/${team.slug}`, { replace: true });
  }

  const kinds = !item && (
        <FilterBar role="group" aria-label={t('history.what')}>
          {KINDS.map((k) => (
            <FilterButton key={k} type="button" aria-pressed={k === kind} onClick={() => update({ kind: k })}>
              {t(`history.kind.${k}`)}
            </FilterButton>
          ))}
        </FilterBar>
  );
  // o jogo é um só para todos: primeiro os dados dele, depois a súmula
  if (kind === 'match')
    return (
      <Form as="div">
        {kinds}
        <p className="hint">{t('sheet.first')}</p>
        <MatchForm
          home={team.name}
          onCancel={() => navigate(`/times/${team.slug}`)}
          onSaved={(match) => {
            leaving.current = true;
            navigate(`/jogos/${match.id}/sumula`, { replace: true });
          }}
        />
      </Form>
    );
  return (
    <Form onSubmit={submit} noValidate>
      {kinds}
      {!admin && <p className="hint">{t('history.hint')}</p>}
      {archive && (
        <>
          <p className="hint">{cover ? t('archive.coverHint') : t('archive.rights', { year: FREE_UNTIL })}</p>
          <FilterBar role="group" aria-label={t('archive.what')}>
            {MEDIA.map((m) => (
              <FilterButton key={m} type="button" aria-pressed={m === draft.medium} onClick={() => update({ medium: m })}>
                {t(`archive.medium.${m}`)}
              </FilterButton>
            ))}
          </FilterBar>
        </>
      )}
      {kind === 'fact' && (
        <Field label={t('history.topic')}>
          <Select value={topic} onChange={(e) => update({ topic: e.target.value as FactTopic })}>
            {TOPICS.map((k) => (
              <option key={k} value={k}>
                {t(`history.topic.${k}`)}
              </option>
            ))}
          </Select>
        </Field>
      )}
      {kind !== 'crest' && !summary && (
        <Field label={nameLabel}>
          <Input value={draft.name} maxLength={80} list={kind === 'trophy' ? 'competitions' : undefined} onChange={(e) => update({ name: e.target.value, ...(kind === 'trophy' && known.has(e.target.value) && { level: known.get(e.target.value)! }) })} />
          <datalist id="competitions">
            {[...known.keys()].map((name) => (
              <option key={name} value={name} />
            ))}
          </datalist>
        </Field>
      )}
      <div className="pair">
        {archive && (
          <>
            {!cover && (
              <Field label={t('archive.date')}>
                <PartialDateInput value={draft.date} onChange={(date) => update({ date })} />
              </Field>
            )}
            <Field label={t(cover ? 'archive.caption' : draft.medium === 'newspaper' ? 'archive.paper' : 'archive.credit')}>
              <Input value={draft.outlet} maxLength={80} onChange={(e) => update({ outlet: e.target.value })} />
            </Field>
          </>
        )}
        {hasYear && (
          <Field label={yearLabel}>
            <Input type="number" inputMode="numeric" value={draft.year} onChange={(e) => update({ year: e.target.value })} />
          </Field>
        )}
        {kind === 'trophy' && (
          <Field label={t('history.level')}>
            <Select value={draft.level} onChange={(e) => update({ level: e.target.value as TrophyLevel })}>
              {LEVELS.map((l) => (
                <option key={l} value={l}>
                  {t(`history.level.${l}`)}
                </option>
              ))}
            </Select>
          </Field>
        )}
        {LASTS.includes(kind) && (
          <Field label={t('history.until')}>
            <Input type="number" inputMode="numeric" value={draft.until} onChange={(e) => update({ until: e.target.value })} />
          </Field>
        )}
        {kind === 'idol' && (
          <Field label={t('history.number')}>
            <Input value={draft.number} maxLength={4} inputMode="numeric" onChange={(e) => update({ number: e.target.value })} />
          </Field>
        )}
      </div>
      {kind === 'crest' && (
        <label className="check">
          <input type="checkbox" checked={draft.decade} onChange={(e) => update({ decade: e.target.checked })} />
          {t('crests.onlyDecade')}
        </label>
      )}
      {games.length > 0 && (
        <Field label={t('history.match')}>
          <Select value={draft.match ?? ''} onChange={(e) => update({ match: e.target.value || null })}>
            <option value="">{t('history.noMatch')}</option>
            {games.map((m) => (
              <option key={m.id} value={m.id}>
                {`${matchTitle(m)}, ${m.date.split('-').reverse().join('/')}`}
              </option>
            ))}
          </Select>
        </Field>
      )}
      {cover && (
        <Field label={t('archive.deck')}>
          <Input value={draft.deck} maxLength={200} onChange={(e) => update({ deck: e.target.value })} />
        </Field>
      )}
      <Field label={t(cover ? 'archive.article' : archive ? 'archive.text' : 'crests.text')}>
        <Textarea value={draft.text} maxLength={archive || kind === 'chapter' ? 4000 : 1000} onChange={(e) => update({ text: e.target.value })} style={{ minHeight: 120 }} />
      </Field>
      {cover && (
        <Field label={t('archive.aside')}>
          <Textarea value={draft.aside} maxLength={1500} placeholder={t('archive.asideHint')} onChange={(e) => update({ aside: e.target.value })} style={{ minHeight: 90 }} />
        </Field>
      )}
      {kind === 'stadium' && <WorksField works={draft.works} onChange={(works) => update({ works })} />}
      <Field label={t('history.source')}>
        <Input value={draft.source} maxLength={300} placeholder={t('history.sourcePlaceholder')} onChange={(e) => update({ source: e.target.value })} />
      </Field>
      <div className="photo" data-whole={['trophy', 'crest', 'fact', 'archive', 'chapter'].includes(kind) || undefined}>
        <PhotoInput
          label={t(archive ? 'archive.image' : kind === 'crest' ? 'crests.photo' : 'history.photo')}
          hint={t('shirtForm.addPhoto')}
          value={draft.photo}
          onUploaded={([image]) => update({ photo: image.url })}
          onRemove={() => update({ photo: null })}
          onBusyChange={(delta) => setUploads((n) => n + delta)}
        />
      </div>
      {cover && chosen && (
        <Suspense>
          <FrontPage piece={{ ...draft, date, name: draft.name || t('archive.headline') }} match={chosen.match} sheet={chosen.sheet} />
        </Suspense>
      )}
      {error && <p role="alert">{error}</p>}
      <div className="actions">
        <Button $variant="solid" disabled={tell.isPending || uploads > 0}>
          {t(admin ? 'common.save' : 'history.send')}
        </Button>
        <Button type="button" $variant="quiet" onClick={() => navigate(`/times/${team.slug}`)}>
          {t('common.cancel')}
        </Button>
      </div>
    </Form>
  );
}

export function HistoryFormPage() {
  const key = useParams().slug!;
  const [params] = useSearchParams();
  const { t } = useT();
  const query = useTeam(key);
  // quem vem da página do jogo já traz o jogo
  const jogo = params.get('jogo');
  const linked = useQuery({ queryKey: ['match', jogo], queryFn: () => api.fetchMatch(jogo!), enabled: !!jogo });
  useTitle(t('team.tell'));
  if (query.isError) return <ErrorState error={query.error} onRetry={query.refetch} />;
  if (!query.data || linked.isLoading) return <Loading />;
  const team = query.data;
  const item = [...team.trophies, ...team.idols, ...team.crests, ...team.moments, ...team.stadiums, ...team.coaches, ...team.facts, ...team.archive, ...team.chapters].find((h) => h.id === params.get('corrigir'));
  const played = team.archive.find((h) => h.id === item?.id)?.played;
  return (
    <>
      <PageHeader>
        <h1>{item ? t('history.fix', { name: item.name || t('team.crestOf', { team: team.name }) }) : t('history.title', { team: team.name })}</h1>
      </PageHeader>
      <HistoryForm key={item?.id} team={team} item={item} start={KINDS.find((k) => k === params.get('tipo')) ?? 'trophy'} about={TOPICS.find((k) => k === params.get('dado')) ?? 'fullname'} game={played ?? linked.data?.match} />
    </>
  );
}
