import { useMemo, useRef, useState, type FormEvent } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import styled from 'styled-components';
import type { FactTopic, History, HistoryInput, HistoryKind, Team, TrophyLevel } from '@/types';
import { useUser } from '@/contexts/AuthContext';
import { useErrorText, useFeedback } from '@/contexts/FeedbackContext';
import { useT } from '@/contexts/LocaleContext';
import { useTeam, useTellHistory } from '@/hooks/history';
import { useLeaveGuard } from '@/hooks/useLeaveGuard';
import { useTitle } from '@/hooks/useTitle';
import { Button, ErrorState, Field, FilterBar, FilterButton, Input, Loading, PageHeader, Select, Textarea } from '@/components/ui';
import { PhotoInput } from '@/components/PhotoInput';
import { LEVELS } from '@/components/TrophyRoom';
import { MatchForm } from '@/components/MatchForm';
import { matchTitle } from '@/components/MatchLine';
import { TOPICS } from '@/components/ClubStory';

const KINDS: HistoryKind[] = ['trophy', 'idol', 'crest', 'moment', 'stadium', 'coach', 'fact', 'match'];
const STAYS: HistoryKind[] = ['idol', 'coach', 'stadium'];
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

function HistoryForm({ team, item, start, about }: { team: Team; item?: History; start: HistoryKind; about: FactTopic }) {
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
    year: item?.year ? String(item.year) : '',
    until: item?.until ? String(item.until) : '',
    decade: item?.decade ?? false,
    level: item?.level ?? ('state' as TrophyLevel),
    number: item?.number ?? '',
    text: item?.text ?? '',
    source: item?.source ?? '',
    photo: item?.photo ?? null,
    match: item?.match ?? null,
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
  const hasYear = kind !== 'fact' || topic === 'founded';
  const nameLabel = kind === 'fact' ? t(`history.topic.${topic}`) : kind === 'crest' || kind === 'match' ? '' : t(({ trophy: 'history.competition', idol: 'history.idol', moment: 'history.happened', stadium: 'history.stadium', coach: 'history.coach' } as const)[kind]);
  const yearLabel = t(({ trophy: 'history.year', idol: 'history.from', coach: 'history.from', crest: 'crests.year', stadium: 'history.home', moment: 'history.when', fact: 'history.when', match: 'history.when' } as const)[kind]);

  // a decisão de um título às vezes fica para o ano seguinte
  const games = ['trophy', 'moment'].includes(kind) ? team.matches.filter((m) => m.id === draft.match || [Number(draft.year), Number(draft.year) + 1].includes(Number(m.date.slice(0, 4)))) : [];

  async function submit(e: FormEvent) {
    e.preventDefault();
    const [year, until] = [draft.year, draft.until].map((v) => (v ? Number(v) : null));
    const wrong = (y: number | null) => y !== null && !(y >= 1860 && y <= 2100);
    if (kind === 'crest' && !draft.photo) return setError(t('crests.needPhoto'));
    if (kind !== 'crest' && !draft.name.trim()) return setError(t('history.needName'));
    if (wrong(year) || wrong(until) || (hasYear && !STAYS.includes(kind) && !year) || (until && (!year || until < year))) return setError(t('wishes.badYear'));
    if (draft.source.trim().length < 3) return setError(t('history.needSource'));
    const input: HistoryInput = { ...draft, team: team.name, topic: kind === 'fact' ? topic : null, year: hasYear ? year : null, until: STAYS.includes(kind) ? until : null, replaces: item?.id ?? null };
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
      {kind !== 'crest' && (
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
        {STAYS.includes(kind) && (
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
      <Field label={t('crests.text')}>
        <Textarea value={draft.text} maxLength={1000} onChange={(e) => update({ text: e.target.value })} style={{ minHeight: 120 }} />
      </Field>
      <Field label={t('history.source')}>
        <Input value={draft.source} maxLength={200} placeholder={t('history.sourcePlaceholder')} onChange={(e) => update({ source: e.target.value })} />
      </Field>
      <div className="photo" data-whole={['trophy', 'crest', 'fact'].includes(kind) || undefined}>
        <PhotoInput
          label={t(kind === 'crest' ? 'crests.photo' : 'history.photo')}
          hint={t('shirtForm.addPhoto')}
          value={draft.photo}
          onUploaded={([image]) => update({ photo: image.url })}
          onRemove={() => update({ photo: null })}
          onBusyChange={(delta) => setUploads((n) => n + delta)}
        />
      </div>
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
  useTitle(t('team.tell'));
  if (query.isError) return <ErrorState error={query.error} onRetry={query.refetch} />;
  if (!query.data) return <Loading />;
  const team = query.data;
  const item = [...team.trophies, ...team.idols, ...team.crests, ...team.moments, ...team.stadiums, ...team.coaches, ...team.facts].find((h) => h.id === params.get('corrigir'));
  return (
    <>
      <PageHeader>
        <h1>{item ? t('history.fix', { name: item.name || t('team.crestOf', { team: team.name }) }) : t('history.title', { team: team.name })}</h1>
      </PageHeader>
      <HistoryForm key={item?.id} team={team} item={item} start={KINDS.find((k) => k === params.get('tipo')) ?? 'trophy'} about={TOPICS.find((k) => k === params.get('dado')) ?? 'fullname'} />
    </>
  );
}
