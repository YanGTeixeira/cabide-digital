import { useMemo, useRef, useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import styled from 'styled-components';
import type { Crest } from '@/types';
import * as api from '@/utils/api';
import { slug } from '@/utils/format';
import { useUser } from '@/contexts/AuthContext';
import { useErrorText, useFeedback } from '@/contexts/FeedbackContext';
import { useT } from '@/contexts/LocaleContext';
import { useViewAs } from '@/contexts/ViewAsContext';
import { useCrests, useDeleteCrest, useSaveCrest } from '@/hooks/crests';
import { useMyShirts } from '@/hooks/shirts';
import { useLeaveGuard } from '@/hooks/useLeaveGuard';
import { useTitle } from '@/hooks/useTitle';
import { Button, EmptyState, ErrorState, Field, IconButton, Input, Loading, PageHeader, Textarea } from '@/components/ui';
import { EditIcon, TrashIcon } from '@/components/icons';
import { PhotoInput } from '@/components/PhotoInput';

/** Os escudos do time em ordem, com o ano na parede, como numa vitrine. */
const Wall = styled.section`
  margin-top: 40px;

  ol {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(200px, 1fr));
    gap: 40px 28px;
    margin: 20px 0 0;
    padding: 0;
    list-style: none;
  }
  img {
    display: block;
    width: 100%;
    height: 190px;
    object-fit: contain;
  }
  h3 {
    margin: 20px 0 0;
    padding-top: 12px;
    border-top: 2px solid var(--ink);
    font-size: var(--text-xl);
    font-weight: 800;
    letter-spacing: -0.02em;
    line-height: 1.15;
    font-variant-numeric: tabular-nums;
  }
  p {
    margin: 8px 0 0;
    line-height: 1.5;
    overflow-wrap: anywhere;
    white-space: pre-line;
  }
  small {
    display: block;
    margin-top: 8px;
    color: var(--ink-2);
    font-size: var(--text-sm);
    line-height: 1.45;
    overflow-wrap: anywhere;
  }
  .actions {
    display: flex;
    margin: 6px 0 0 -8px;
  }
  @media (max-width: 560px) {
    ol {
      grid-template-columns: minmax(0, 1fr);
      gap: 36px;
    }
  }
`;
const Form = styled.form`
  display: grid;
  grid-template-columns: 170px minmax(0, 1fr);
  gap: 20px;
  max-width: 760px;
  padding: 20px;
  border-radius: var(--radius-lg);
  background: var(--surface);

  h2 {
    grid-column: 1 / -1;
    margin: 0;
  }
  /* o escudo inteiro, sem cortar as pontas */
  .photo img {
    padding: 12px;
    object-fit: contain;
  }
  .fields,
  .pair {
    display: grid;
    align-content: start;
    gap: 16px;
  }
  .pair {
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 180px), 1fr));
  }
  .check {
    display: flex;
    align-items: center;
    gap: 10px;
    min-height: 44px;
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
  @media (max-width: 560px) {
    grid-template-columns: minmax(0, 1fr);

    .photo {
      max-width: 170px;
    }
  }
`;

function CrestForm({ crest, team, onDone }: { crest?: Crest; team: string; onDone: () => void }) {
  const { t } = useT();
  const { notify, confirm } = useFeedback();
  const errorText = useErrorText();
  const save = useSaveCrest();
  const [draft, setDraft] = useState({ team: crest?.team ?? team, year: crest ? String(crest.year) : '', decade: crest?.decade ?? false, text: crest?.text ?? '', source: crest?.source ?? '', photo: crest?.photo ?? null });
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
  async function submit(e: FormEvent) {
    e.preventDefault();
    const year = Number(draft.year);
    if (!draft.photo) return setError(t('crests.needPhoto'));
    if (!draft.team.trim()) return setError(t('wishes.needTeam'));
    if (!(year >= 1860 && year <= 2100)) return setError(t('wishes.badYear'));
    try {
      await save.mutateAsync({ id: crest?.id, ...draft, year, photo: draft.photo });
    } catch (err) {
      return setError(errorText(err));
    }
    leaving.current = true;
    notify(t('crests.saved'));
    onDone();
  }
  async function cancel() {
    if (dirty && !(await confirm({ message: t('shirtForm.leave'), confirmLabel: t('shirtForm.leaveConfirm') }))) return;
    leaving.current = true;
    onDone();
  }
  return (
    <Form onSubmit={submit} noValidate>
      <h2>{t(crest ? 'crests.edit' : 'crests.add')}</h2>
      <div className="photo">
        <PhotoInput
          label={t('crests.photo')}
          hint={t('shirtForm.addPhoto')}
          value={draft.photo}
          onUploaded={([image]) => update({ photo: image.url })}
          onRemove={() => update({ photo: null })}
          onBusyChange={(delta) => setUploads((n) => n + delta)}
        />
      </div>
      <div className="fields">
        <div className="pair">
          <Field label={t('shirtForm.team')}>
            <Input value={draft.team} maxLength={80} onChange={(e) => update({ team: e.target.value })} />
          </Field>
          <Field label={t('crests.year')}>
            <Input type="number" inputMode="numeric" value={draft.year} placeholder={t('shirtForm.yearPlaceholder')} onChange={(e) => update({ year: e.target.value })} />
          </Field>
        </div>
        <label className="check">
          <input type="checkbox" checked={draft.decade} onChange={(e) => update({ decade: e.target.checked })} />
          {t('crests.onlyDecade')}
        </label>
        <Field label={t('crests.text')}>
          <Textarea value={draft.text} maxLength={600} placeholder={t('crests.textPlaceholder')} onChange={(e) => update({ text: e.target.value })} style={{ minHeight: 100 }} />
        </Field>
        <Field label={t('crests.source')}>
          <Input value={draft.source} maxLength={200} onChange={(e) => update({ source: e.target.value })} />
        </Field>
        {error && <p role="alert">{error}</p>}
        <div className="actions">
          <Button $variant="solid" disabled={save.isPending || uploads > 0}>
            {t('common.save')}
          </Button>
          <Button type="button" $variant="quiet" onClick={cancel}>
            {t('common.cancel')}
          </Button>
        </div>
      </div>
    </Form>
  );
}

export function CrestsPage() {
  const id = useParams().id!;
  const { t } = useT();
  const { confirm, notify } = useFeedback();
  const { viewAs } = useViewAs();
  const own = useUser().id === id && !viewAs;
  const person = useQuery({ queryKey: ['user', id], queryFn: () => api.fetchUser(id) });
  const query = useCrests(id);
  const shirts = useMyShirts().data;
  const remove = useDeleteCrest();
  const [open, setOpen] = useState<Crest | 'new' | null>(null);
  useTitle(t('crests.title'));
  const teams = useMemo(() => {
    const groups = new Map<string, Crest[]>();
    for (const c of query.data ?? []) groups.set(slug(c.team), [...(groups.get(slug(c.team)) ?? []), c]);
    return [...groups.values()].sort((a, b) => a[0].team.localeCompare(b[0].team));
  }, [query.data]);
  if (person.isError) return <ErrorState error={person.error} onRetry={person.refetch} />;
  if (query.isError) return <ErrorState error={query.error} onRetry={query.refetch} />;
  if (!person.data || !query.data) return <Loading />;

  const show = (what: Crest | 'new') => {
    setOpen(what);
    window.scrollTo({ top: 0 });
  };
  const when = (c: Crest) => (c.decade ? t('crests.decade', { year: Math.floor(c.year / 10) * 10 }) : String(c.year));
  async function handleRemove(c: Crest) {
    if (!(await confirm({ message: t('crests.confirmRemove', { name: `${c.team}, ${when(c)}` }), confirmLabel: t('common.remove') }))) return;
    remove.mutate(c.id, { onSuccess: () => notify(t('crests.removed')) });
  }
  return (
    <>
      <PageHeader>
        <h1>{t('crests.title')}</h1>
        <p>
          <Link to={`/pessoas/${id}`}>
            <u>{t('sponsors.of', { name: person.data.user.name })}</u>
          </Link>
        </p>
      </PageHeader>
      {own && !open && (
        <Button $variant="solid" onClick={() => show('new')}>
          {t('crests.add')}
        </Button>
      )}
      {own && open && <CrestForm key={open === 'new' ? 'new' : open.id} crest={open === 'new' ? undefined : open} team={teams[0]?.[0].team ?? shirts?.find((s) => s.team)?.team ?? ''} onDone={() => setOpen(null)} />}
      {teams.map((crests) => (
        <Wall key={slug(crests[0].team)}>
          <h2>{crests[0].team}</h2>
          <ol>
            {crests.map((c) => (
              <li key={c.id}>
                <img src={api.mediaUrl(c.photo)} alt={t('crests.alt', { team: c.team, when: when(c) })} loading="lazy" />
                <h3>{when(c)}</h3>
                {c.text && <p>{c.text}</p>}
                {c.source && <small>{t('crests.sourceValue', { source: c.source })}</small>}
                {own && (
                  <div className="actions">
                    <IconButton aria-label={`${t('common.edit')}: ${when(c)}`} onClick={() => show(c)}>
                      <EditIcon size={18} />
                    </IconButton>
                    <IconButton aria-label={`${t('common.remove')}: ${when(c)}`} disabled={remove.isPending} onClick={() => handleRemove(c)}>
                      <TrashIcon size={18} />
                    </IconButton>
                  </div>
                )}
              </li>
            ))}
          </ol>
        </Wall>
      ))}
      {!teams.length && !open && <EmptyState>{t(own ? 'crests.emptyOwn' : 'crests.empty')}</EmptyState>}
    </>
  );
}
