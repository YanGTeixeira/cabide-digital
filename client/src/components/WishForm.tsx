import { useMemo, useRef, useState, type FormEvent } from 'react';
import styled from 'styled-components';
import type { Wish, WishInput } from '@/types';
import { SHIRT_TYPES } from '@/utils/shirtHelpers';
import { useErrorText, useFeedback } from '@/contexts/FeedbackContext';
import { useT } from '@/contexts/LocaleContext';
import { useMyShirts } from '@/hooks/shirts';
import { useLeaveGuard } from '@/hooks/useLeaveGuard';
import { useSaveWish } from '@/hooks/wishes';
import { Button, Field, Input, Select, Textarea } from '@/components/ui';
import { PhotoInput } from '@/components/PhotoInput';

const Form = styled.form`
  display: grid;
  gap: 16px;
  max-width: 760px;
  margin-bottom: 40px;
  padding: 20px;
  border-radius: var(--radius-lg);
  background: var(--surface);

  h2 {
    margin: 0;
  }
  > div {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 200px), 1fr));
    gap: 16px;
  }
  .photo {
    display: block;
    width: 170px;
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

const number = (text: string) => (text ? Number(text) : null);

export function WishForm({ wish, start, onDone }: { wish?: Wish; start?: Partial<WishInput>; onDone: () => void }) {
  const { t } = useT();
  const { notify, confirm } = useFeedback();
  const errorText = useErrorText();
  const save = useSaveWish();
  const shirts = useMyShirts().data;
  // o time que a pessoa mais coleciona já vem escolhido, e os outros ficam de sugestão
  const teams = useMemo(() => {
    const count = new Map<string, number>();
    for (const s of shirts ?? []) if (s.team) count.set(s.team, (count.get(s.team) ?? 0) + 1);
    return [...count].sort((a, b) => b[1] - a[1]).map(([team]) => team);
  }, [shirts]);
  const [draft, setDraft] = useState<WishInput>(() =>
    wish
      ? { team: wish.team, year: wish.year, type: wish.type, size: wish.size, note: wish.note, priority: wish.priority, maxPrice: wish.maxPrice, photo: wish.photo }
      : { team: teams[0] ?? '', year: null, type: 'Primeira camisa', size: '', note: '', priority: 2, maxPrice: null, photo: null, ...start }
  );
  const [dirty, setDirty] = useState(false);
  const [uploads, setUploads] = useState(0);
  const [error, setError] = useState('');
  const leaving = useRef(false);
  useLeaveGuard(dirty, leaving);
  const update = (patch: Partial<WishInput>) => {
    setDraft((d) => ({ ...d, ...patch }));
    setDirty(true);
    setError('');
  };

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!draft.team.trim()) return setError(t('wishes.needTeam'));
    if (draft.year !== null && !(draft.year >= 1860 && draft.year <= 2100)) return setError(t('wishes.badYear'));
    try {
      await save.mutateAsync({ id: wish?.id, ...draft });
    } catch (err) {
      return setError(errorText(err));
    }
    leaving.current = true;
    notify(t('wishes.saved'));
    onDone();
  }
  async function cancel() {
    if (dirty && !(await confirm({ message: t('shirtForm.leave'), confirmLabel: t('shirtForm.leaveConfirm') }))) return;
    leaving.current = true;
    onDone();
  }

  return (
    <Form onSubmit={submit} noValidate>
      <h2>{t(wish ? 'wishes.edit' : 'wishes.add')}</h2>
      <div className="photo">
        <PhotoInput
          label={t('wishes.photo')}
          hint={t('shirtForm.addPhoto')}
          value={draft.photo}
          onUploaded={([image]) => update({ photo: image.url })}
          onRemove={() => update({ photo: null })}
          onBusyChange={(delta) => setUploads((n) => n + delta)}
        />
      </div>
      <div>
        <Field label={t('shirtForm.team')}>
          <Input value={draft.team} maxLength={80} list="wish-teams" autoFocus={!draft.team} onChange={(e) => update({ team: e.target.value })} />
          <datalist id="wish-teams">
            {teams.map((team) => (
              <option key={team} value={team} />
            ))}
          </datalist>
        </Field>
        <Field label={t('shirtForm.year')}>
          <Input type="number" inputMode="numeric" value={draft.year ?? ''} placeholder={t('shirtForm.yearPlaceholder')} onChange={(e) => update({ year: number(e.target.value) })} />
        </Field>
        <Field label={t('shirtForm.type')}>
          <Select value={draft.type} onChange={(e) => update({ type: e.target.value })}>
            {SHIRT_TYPES.map((v) => (
              <option key={v} value={v}>
                {v === 'Outros' ? t('wishes.anyType') : t(`type.${v}`)}
              </option>
            ))}
          </Select>
        </Field>
        <Field label={t('wishes.priority')}>
          <Select value={draft.priority} onChange={(e) => update({ priority: Number(e.target.value) as Wish['priority'] })}>
            {([3, 2, 1] as const).map((v) => (
              <option key={v} value={v}>
                {t(`wishes.priority.${v}`)}
              </option>
            ))}
          </Select>
        </Field>
        <Field label={t('shirtForm.size')}>
          <Input value={draft.size} maxLength={20} placeholder={t('shirtForm.sizePlaceholder')} onChange={(e) => update({ size: e.target.value })} />
        </Field>
        <Field label={t('wishes.maxPrice')}>
          <Input type="number" inputMode="decimal" min={0} value={draft.maxPrice ?? ''} onChange={(e) => update({ maxPrice: number(e.target.value) })} />
        </Field>
      </div>
      <Field label={t('wishes.note')}>
        <Textarea value={draft.note} maxLength={500} placeholder={t('wishes.notePlaceholder')} onChange={(e) => update({ note: e.target.value })} style={{ minHeight: 80 }} />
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
    </Form>
  );
}
