import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import styled from 'styled-components';
import * as api from '@/utils/api';
import { formatPartialDate } from '@/utils/format';
import { useAuth } from '@/contexts/AuthContext';
import { useFeedback } from '@/contexts/FeedbackContext';
import { useT } from '@/contexts/LocaleContext';
import { useViewAs } from '@/contexts/ViewAsContext';
import { useRemoveSheet } from '@/hooks/history';
import { useTitle } from '@/hooks/useTitle';
import { Button, ButtonLink, EmptyState, ErrorState, Loading, Panel } from '@/components/ui';
import { ArchiveReader, ArchiveWall } from '@/components/Archive';
import { MatchForm } from '@/components/MatchForm';
import { matchTitle } from '@/components/MatchLine';
import { MatchSheet, Scoreboard } from '@/components/MatchSheet';
import { ShirtRail } from '@/components/ShirtRail';

const Head = styled.header`
  display: grid;
  gap: 24px;
  margin-bottom: 40px;

  .when {
    margin: 0;
    color: var(--ink-2);
    font-size: var(--text-lg);
    text-align: center;
  }
  .tools {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 10px;
  }
`;
const Section = styled.section`
  margin-bottom: 56px;

  > h2 {
    margin-bottom: 20px;
  }
  .by {
    margin: 6px 0 0;
    color: var(--ink-2);
    font-size: var(--text-sm);
  }
`;

export function MatchPage() {
  const { id } = useParams();
  const { t, locale } = useT();
  const { notify, confirm } = useFeedback();
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState(false);
  const [piece, setPiece] = useState<string | null>(null);
  const { viewAs } = useViewAs();
  const admin = !!useAuth().user?.admin && !viewAs;
  const remove = useRemoveSheet();
  const query = useQuery({ queryKey: ['match', id], queryFn: () => api.fetchMatch(id!) });
  useTitle(query.data ? matchTitle(query.data.match) : t('matches.title'));
  if (query.isPending) return <Loading />;
  if (query.isError) return <ErrorState error={query.error} onRetry={query.refetch} />;
  const { match, sheet, author, home, away, shirts } = query.data;
  const archive = query.data.archive.map((h) => ({ ...h, played: match, sheet }));
  const pages = { home, away };
  async function handleRemove() {
    if (await confirm({ message: t('sheet.confirmRemove'), confirmLabel: t('common.remove') })) remove.mutate(match.id);
  }
  return (
    <>
      <Head>
        <h1 className="sr-only">{matchTitle(match)}</h1>
        <Scoreboard match={match} sheet={sheet} pages={pages} />
        <p className="when">{[formatPartialDate(match.date, locale), match.competition, match.stadium].filter(Boolean).join(', ')}</p>
        {!viewAs && (
          <div className="tools">
            <ButtonLink $variant={sheet ? undefined : 'solid'} to={`/jogos/${match.id}/sumula`}>
              {t(sheet ? 'sheet.fix' : 'sheet.tell')}
            </ButtonLink>
            <ButtonLink to={`/times/${home.slug}/contar?tipo=archive&jogo=${match.id}`}>{t('archive.add')}</ButtonLink>
            {match.canEdit && !editing && <Button onClick={() => setEditing(true)}>{t('matches.edit')}</Button>}
            {admin && sheet && (
              <Button $variant="danger" disabled={remove.isPending} onClick={handleRemove}>
                {t('sheet.remove')}
              </Button>
            )}
          </div>
        )}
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
              for (const key of ['match', 'shirt', 'matchSearch', 'teams']) queryClient.invalidateQueries({ queryKey: [key] });
            }}
          />
        </Panel>
      )}
      {sheet && (
        <Section>
          <h2>{t('sheet.title')}</h2>
          <MatchSheet match={match} sheet={sheet} pages={pages} />
          {author && (
            <p className="by">
              {t('team.toldBy')}{' '}
              <Link to={`/pessoas/${author.id}`}>
                <u>{author.name}</u>
              </Link>
            </p>
          )}
        </Section>
      )}
      {[archive.filter((h) => h.medium !== 'edition'), archive.filter((h) => h.medium === 'edition')].map(
        (list, i) =>
          list.length > 0 && (
            <Section key={i}>
              <h2>{t(i ? 'archive.cover' : 'archive.ofMatch')}</h2>
              <ArchiveWall pieces={list} onOpen={(h) => setPiece(h.id)} />
            </Section>
          )
      )}
      {piece && (
        <ArchiveReader
          pieces={archive}
          start={piece}
          onClose={() => setPiece(null)}
          tools={viewAs ? undefined : (h) => <ButtonLink to={`/times/${h.slug}/contar?corrigir=${h.id}`}>{t(admin ? 'common.edit' : 'team.fix')}</ButtonLink>}
        />
      )}
      {shirts.length ? (
        <section>
          <h2 style={{ marginBottom: 20 }}>{t('matches.shirts')}</h2>
          <ShirtRail shirts={shirts} />
        </section>
      ) : (
        !sheet && !archive.length && <EmptyState>{t('matches.noShirts')}</EmptyState>
      )}
    </>
  );
}
