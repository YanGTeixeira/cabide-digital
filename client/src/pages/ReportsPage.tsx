import { Link, Navigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import styled from 'styled-components';
import type { Report } from '@/types';
import * as api from '@/utils/api';
import { timeAgo } from '@/utils/format';
import { useUser } from '@/contexts/AuthContext';
import { useFeedback } from '@/contexts/FeedbackContext';
import { useT } from '@/contexts/LocaleContext';
import { useTitle } from '@/hooks/useTitle';
import { Button, EmptyState, ErrorState, Loading, PageHeader } from '@/components/ui';

const Item = styled.article`
  max-width: 760px;
  padding: 20px 0;
  border-top: 1px solid var(--line);

  h2 {
    font-size: var(--text-lg);
  }
  p {
    margin-top: 6px;
    overflow-wrap: anywhere;
    white-space: pre-line;
  }
  .quiet {
    color: var(--ink-2);
  }
  blockquote {
    display: flex;
    align-items: start;
    gap: 14px;
    max-height: 260px;
    margin: 14px 0;
    padding: 14px;
    overflow-y: auto;
    border-radius: var(--radius);
    background: var(--surface);
  }
  blockquote p {
    margin: 0;
  }
  img {
    width: 84px;
    border-radius: var(--radius-photo);
  }
  a {
    text-decoration: underline;
    text-underline-offset: 3px;
  }
  .tools {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
  }
`;
const PATH: Partial<Record<Report['kind'], string>> = { person: '/pessoas/', shirt: '/camisas/', room: '/salas/', post: '/publicacoes/' };

function One({ report: r }: { report: Report }) {
  const { t, locale } = useT();
  const { confirm, notify, notifyError } = useFeedback();
  const queryClient = useQueryClient();
  const solve = useMutation({
    mutationFn: (action: 'keep' | 'remove') => api.solveReport(r.id, action),
    onSuccess: () => notify(t('report.solved')),
    onError: notifyError,
    onSettled: () => queryClient.invalidateQueries(),
  });
  const down = t(r.kind === 'shirt' || r.kind === 'room' ? 'report.hide' : 'report.remove');
  async function handleRemove() {
    if (await confirm({ message: t('report.confirm'), confirmLabel: down })) solve.mutate('remove');
  }
  return (
    <Item>
      <h2>{t(`report.reason.${r.reason}`)}</h2>
      <p className="quiet">
        {t(`report.kind.${r.kind}`)}, {t('report.of')} <Link to={`/pessoas/${r.about.id}`}>{r.about.name}</Link>. {t('report.by')} <Link to={`/pessoas/${r.by.id}`}>{r.by.name}</Link>, {timeAgo(r.createdAt, locale)}
      </p>
      {r.text && <p>{r.text}</p>}
      {(r.excerpt || r.thumb) && (
        <blockquote>
          {r.thumb && <img src={api.mediaUrl(r.thumb)} alt="" />}
          <p>{r.excerpt}</p>
        </blockquote>
      )}
      <div className="tools">
        {r.kind !== 'person' && (
          <Button $variant="danger" onClick={handleRemove} disabled={solve.isPending}>
            {down}
          </Button>
        )}
        <Button onClick={() => solve.mutate('keep')} disabled={solve.isPending}>
          {t(r.kind === 'person' ? 'report.done' : 'report.keep')}
        </Button>
        {PATH[r.kind] && (
          <Button as={Link} {...{ to: PATH[r.kind] + r.target }} $variant="quiet">
            {t('report.open')}
          </Button>
        )}
      </div>
    </Item>
  );
}

/** Só quem administra: o que as pessoas denunciaram, da mais antiga para a mais nova. */
export function ReportsPage() {
  const { t } = useT();
  const { admin } = useUser();
  const query = useQuery({ queryKey: ['reports'], queryFn: api.fetchReports, enabled: admin });
  useTitle(t('report.many'));
  if (!admin) return <Navigate to="/colecao" replace />;
  if (query.isError) return <ErrorState error={query.error} onRetry={query.refetch} />;
  if (!query.data) return <Loading />;
  return (
    <>
      <PageHeader>
        <h1>{t('report.many')}</h1>
      </PageHeader>
      {query.data.reports.length ? query.data.reports.map((r) => <One key={r.id} report={r} />) : <EmptyState>{t('report.none')}</EmptyState>}
    </>
  );
}
