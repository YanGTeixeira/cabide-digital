import { useState, type KeyboardEvent } from 'react';
import { useMutation } from '@tanstack/react-query';
import styled from 'styled-components';
import type { Match, MatchInput } from '@/types';
import * as api from '@/utils/api';
import { useFeedback } from '@/contexts/FeedbackContext';
import { useT } from '@/contexts/LocaleContext';
import { Button, Field, Input } from '@/components/ui';
import { PartialDateInput } from '@/components/PartialDateInput';

const Grid = styled.div`
  display: grid;
  grid-template-columns: minmax(0, 1fr) 88px 88px minmax(0, 1fr);
  align-items: end;
  gap: 14px;

  > .half {
    grid-column: span 2;
  }
  > .row {
    grid-column: 1 / -1;
    display: flex;
    gap: 10px;
  }
  @media (max-width: 560px) {
    grid-template-columns: 1fr 1fr;
    > .team {
      grid-column: 1 / -1;
    }
    > .home {
      order: -2;
    }
    > .away {
      order: -1;
    }
  }
`;

const BLANK: MatchInput = { home: '', away: '', homeScore: null, awayScore: null, date: '', competition: '', stadium: '' };

/** Cadastra ou corrige um jogo. Não é um <form>: também aparece dentro do formulário da camisa. */
export function MatchForm({ match, home = '', onSaved, onCancel }: { match?: Match; home?: string; onSaved: (match: Match) => void; onCancel: () => void }) {
  const { t } = useT();
  const { notifyError } = useFeedback();
  const [draft, setDraft] = useState<MatchInput>(() => {
    if (!match) return { ...BLANK, home };
    const { id: _id, canEdit: _canEdit, hasSheet: _hasSheet, ...rest } = match;
    return rest;
  });
  const save = useMutation({
    mutationFn: () => (match ? api.updateMatch(match.id, draft) : api.createMatch(draft)),
    onSuccess: (d) => onSaved(d.match),
    onError: notifyError,
  });
  const text = (key: 'home' | 'away' | 'competition' | 'stadium') => (
    <Input value={draft[key]} maxLength={80} onChange={(e) => setDraft({ ...draft, [key]: e.target.value })} />
  );
  const goals = (key: 'homeScore' | 'awayScore') => (
    <Input
      type="number"
      inputMode="numeric"
      min={0}
      max={99}
      aria-label={t(`matches.${key}`)}
      value={draft[key] ?? ''}
      onChange={(e) => setDraft({ ...draft, [key]: e.target.value ? parseInt(e.target.value, 10) : null })}
    />
  );
  // Enter salva o jogo, não a camisa inteira
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key !== 'Enter' || !(e.target instanceof HTMLInputElement)) return;
    e.preventDefault();
    if (ready && !save.isPending) save.mutate();
  };
  const ready = !!draft.home.trim() && !!draft.away.trim() && !!draft.date;

  return (
    <Grid onKeyDown={onKeyDown}>
      <div className="team home">
        <Field label={t('matches.home')}>{text('home')}</Field>
      </div>
      {goals('homeScore')}
      {goals('awayScore')}
      <div className="team away">
        <Field label={t('matches.away')}>{text('away')}</Field>
      </div>
      <div className="half">
        <Field label={t('matches.date')}>
          <PartialDateInput value={draft.date} onChange={(date) => setDraft({ ...draft, date })} />
        </Field>
      </div>
      <div className="half">
        <Field label={t('matches.competition')}>{text('competition')}</Field>
      </div>
      <div className="half">
        <Field label={t('matches.stadium')}>{text('stadium')}</Field>
      </div>
      <div className="row">
        <Button type="button" onClick={() => save.mutate()} disabled={!ready || save.isPending}>
          {match ? t('common.save') : t('matches.new')}
        </Button>
        <Button type="button" $variant="quiet" onClick={onCancel}>
          {t('common.cancel')}
        </Button>
      </div>
    </Grid>
  );
}
