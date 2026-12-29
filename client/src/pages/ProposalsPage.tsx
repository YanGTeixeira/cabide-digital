import { useState } from 'react';
import { Link } from 'react-router-dom';
import styled from 'styled-components';
import type { History, Match, MyProposal, Proposal, Sheet } from '@/types';
import * as api from '@/utils/api';
import { useFeedback } from '@/contexts/FeedbackContext';
import { useT } from '@/contexts/LocaleContext';
import { useApprove, useDeleteHistory, useProposals, useRefuse } from '@/hooks/history';
import { useTitle } from '@/hooks/useTitle';
import { Button, EmptyState, ErrorState, Field, Input, Loading, PageHeader } from '@/components/ui';
import { Source } from '@/components/ClubStory';
import { matchTitle } from '@/components/MatchLine';
import { MatchSheet, Scoreboard, useSheetChanges } from '@/components/MatchSheet';
import { useWhen } from '@/hooks/useWhen';

const List = styled.section`
  max-width: 760px;
  margin-bottom: 48px;

  article {
    padding: 20px 0;
    border-top: 1px solid var(--line);
  }
  h3 {
    margin: 0;
    overflow-wrap: anywhere;
    font-size: var(--text-lg);
    font-weight: 700;
  }
  p {
    margin: 6px 0 0;
    line-height: 1.5;
    overflow-wrap: anywhere;
    white-space: pre-line;
  }
  .quiet {
    color: var(--ink-2);
  }
  img {
    display: block;
    height: 130px;
    max-width: 100%;
    margin-top: 12px;
    object-fit: contain;
  }
  .compare {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 260px), 1fr));
    gap: 20px;
    margin-top: 12px;
  }
  .tools {
    display: flex;
    flex-wrap: wrap;
    align-items: end;
    gap: 10px;
    margin-top: 16px;
  }
  form {
    flex: 1 1 100%;
    display: grid;
    gap: 10px;
  }
`;

function Content({ item, label }: { item: History; label?: string }) {
  const { t } = useT();
  const when = useWhen();
  return (
    <div>
      {label && <p className="quiet">{label}</p>}
      <h3>{[item.kind === 'crest' ? t('team.crestOf', { team: item.team }) : item.name, item.number, when(item)].filter(Boolean).join(', ')}</h3>
      {item.level && <p className="quiet">{t(`history.level.${item.level}`)}</p>}
      {item.photo && <img src={api.mediaUrl(item.photo)} alt="" />}
      {item.outlet && <p className="quiet">{item.outlet}</p>}
      {item.text && <p>{item.text}</p>}
      {item.works.map((w, i) => (
        <p key={i}>
          <b>{`${w.year}, ${w.title}`}</b>
          {w.text && `\n${w.text}`}
          {w.source && `\n${t('crests.sourceValue', { source: w.source })}`}
        </p>
      ))}
      <p className="quiet">
        <Source item={item} />
      </p>
    </div>
  );
}

/** Uma súmula proposta: o placar do jogo, com os gols contados, e o resto da ficha. */
function SheetContent({ match, sheet, label }: { match: Match; sheet: Sheet; label?: string }) {
  return (
    <div>
      {label && <p className="quiet">{label}</p>}
      <h3 style={{ marginBottom: 20 }}>
        <Link to={`/jogos/${match.id}`}>{matchTitle(match)}</Link>
      </h3>
      <Scoreboard match={match} sheet={sheet} />
      <div style={{ marginTop: 28 }}>
        <MatchSheet match={match} sheet={sheet} />
      </div>
    </div>
  );
}
const Told = ({ item }: { item: MyProposal }) => (
  item.played && item.sheet ? (
    <SheetContent match={item.played} sheet={item.sheet} />
  ) : (
    <>
      <Content item={item} />
      {item.played && (
        <p>
          <Link to={`/jogos/${item.played.id}`}>
            <u>{matchTitle(item.played)}</u>
          </Link>
        </p>
      )}
    </>
  )
);

function Waiting({ item }: { item: Proposal }) {
  const { t } = useT();
  const { notify } = useFeedback();
  const approve = useApprove();
  const refuse = useRefuse();
  const [saying, setSaying] = useState(false);
  const [reason, setReason] = useState('');
  const busy = approve.isPending || refuse.isPending;
  const changes = useSheetChanges();
  return (
    <article>
      <p className="quiet" style={{ marginTop: 0 }}>
        <Link to={`/times/${item.slug}`}>
          <u>{item.team}</u>
        </Link>
        {', '}
        {t(`history.kind.${item.kind}`).toLowerCase()}
        {item.author && `, ${t('history.by', { name: item.author.name })}`}
      </p>
      {item.played && item.sheet && item.sheetBefore ? (
        <>
          <p>{t('sheet.changes', { list: changes(item.played, item.sheetBefore, item.sheet).join(', ') || t('sheet.noChanges') })}</p>
          <div className="compare">
            <SheetContent match={item.played} sheet={item.sheetBefore} label={t('history.now')} />
            <SheetContent match={item.played} sheet={item.sheet} label={t('history.after')} />
          </div>
        </>
      ) : item.before ? (
        <div className="compare">
          <Content item={item.before} label={t('history.now')} />
          <Content item={item} label={t('history.after')} />
        </div>
      ) : (
        <Told item={item} />
      )}
      <div className="tools">
        {saying ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              refuse.mutate({ id: item.id, reason }, { onSuccess: () => notify(t('history.refused')) });
            }}
          >
            <Field label={t('history.reason')}>
              <Input value={reason} maxLength={300} autoFocus onChange={(e) => setReason(e.target.value)} />
            </Field>
            <div className="tools" style={{ marginTop: 0 }}>
              <Button $variant="danger" disabled={busy}>
                {t('history.refuse')}
              </Button>
              <Button type="button" $variant="quiet" onClick={() => setSaying(false)}>
                {t('common.cancel')}
              </Button>
            </div>
          </form>
        ) : (
          <>
            <Button $variant="solid" disabled={busy} onClick={() => approve.mutate(item.id, { onSuccess: () => notify(t('history.approved')) })}>
              {t('history.approve')}
            </Button>
            <Button disabled={busy} onClick={() => setSaying(true)}>
              {t('history.refuse')}
            </Button>
          </>
        )}
      </div>
    </article>
  );
}

/** O que eu propus e, para quem administra, o que espera resposta. */
export function ProposalsPage() {
  const { t } = useT();
  const query = useProposals();
  const remove = useDeleteHistory();
  useTitle(t('history.proposals'));
  if (query.isPending) return <Loading />;
  if (query.isError) return <ErrorState error={query.error} onRetry={query.refetch} />;
  const { mine, waiting } = query.data;
  return (
    <>
      <PageHeader>
        <h1>{t('history.proposals')}</h1>
      </PageHeader>
      {waiting.length > 0 && (
        <List>
          <h2>{t('history.waiting')}</h2>
          {waiting.map((h) => (
            <Waiting key={h.id} item={h} />
          ))}
        </List>
      )}
      {mine.length > 0 && (
        <List>
          <h2>{t('team.mine')}</h2>
          {mine.map((h) => (
            <article key={h.id}>
              <p className="quiet" style={{ marginTop: 0 }}>
                {t(h.status === 'refused' ? 'history.wasRefused' : 'history.isWaiting')}
              </p>
              {h.reason && <p>{h.reason}</p>}
              <Told item={h} />
              <div className="tools">
                <Button disabled={remove.isPending} onClick={() => remove.mutate(h.id)}>
                  {t(h.status === 'refused' ? 'common.remove' : 'history.giveUp')}
                </Button>
              </div>
            </article>
          ))}
        </List>
      )}
      {!mine.length && !waiting.length && <EmptyState>{t('history.nothing')}</EmptyState>}
    </>
  );
}
