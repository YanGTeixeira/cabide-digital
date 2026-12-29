import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import styled from 'styled-components';
import * as api from '@/utils/api';
import { formatPartialDate } from '@/utils/format';
import { useFeedback } from '@/contexts/FeedbackContext';
import { useT } from '@/contexts/LocaleContext';
import { Button, EmptyState, ErrorState, Loading, Panel } from '@/components/ui';
import { MatchForm } from '@/components/MatchForm';
import { matchTitle } from '@/components/MatchLine';
import { ShirtRail } from '@/components/ShirtRail';

const Head = styled.header`
  display: grid;
  justify-items: start;
  gap: 8px;
  margin-bottom: 36px;

  p {
    color: var(--ink-2);
    font-size: var(--text-lg);
  }
`;

export function MatchPage() {
  const { id } = useParams();
  const { t, locale } = useT();
  const { notify } = useFeedback();
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState(false);
  const query = useQuery({ queryKey: ['match', id], queryFn: () => api.fetchMatch(id!) });
  if (query.isPending) return <Loading />;
  if (query.isError) return <ErrorState error={query.error} onRetry={query.refetch} />;
  const { match, shirts } = query.data;
  return (
    <>
      <Head>
        <h1>{matchTitle(match)}</h1>
        <p>{[formatPartialDate(match.date, locale), match.competition, match.stadium].filter(Boolean).join(', ')}</p>
        {match.canEdit && !editing && <Button onClick={() => setEditing(true)}>{t('matches.edit')}</Button>}
      </Head>
      {editing && (
        <Panel style={{ marginBottom: 36 }}>
          <MatchForm
            match={match}
            onCancel={() => setEditing(false)}
            onSaved={() => {
              setEditing(false);
              notify(t('matches.saved'));
              // o placar também aparece nas fichas e na busca
              for (const key of ['match', 'shirt', 'matchSearch']) queryClient.invalidateQueries({ queryKey: [key] });
            }}
          />
        </Panel>
      )}
      {shirts.length ? (
        <section>
          <h2 style={{ marginBottom: 20 }}>{t('matches.shirts')}</h2>
          <ShirtRail shirts={shirts} />
        </section>
      ) : (
        <EmptyState>{t('matches.noShirts')}</EmptyState>
      )}
    </>
  );
}
