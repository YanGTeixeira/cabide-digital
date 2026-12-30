import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import styled from 'styled-components';
import type { History, ShirtSummary, Team, TeamMark } from '@/types';
import * as api from '@/utils/api';
import { replicaOf } from '@/utils/cups';
import { slug } from '@/utils/format';
import { useAuth } from '@/contexts/AuthContext';
import { useFeedback } from '@/contexts/FeedbackContext';
import { useT } from '@/contexts/LocaleContext';
import { useViewAs } from '@/contexts/ViewAsContext';
import { useDeleteHistory, useProposals, useTeam } from '@/hooks/history';
import { useTitle } from '@/hooks/useTitle';
import { useWhen } from '@/hooks/useWhen';
import { Button, ButtonLink, ErrorState, IconButton, Loading, Modal } from '@/components/ui';
import { CloseIcon, ShieldIcon } from '@/components/icons';
import { Cup, TrophyRoom } from '@/components/TrophyRoom';
import { IdolShelf, JerseyBack } from '@/components/IdolShelf';
import { ArchiveReader, ArchiveRow, ArchiveWall } from '@/components/Archive';
import { Chapters, ClubFile, Coaches, GameOf, HistoricMatches, Missing, Source, Timeline } from '@/components/ClubStory';
import { Stadiums } from '@/components/Stadiums';
import { Linked } from '@/components/Linked';
import { ShirtRail } from '@/components/ShirtRail';

const Cup3D = lazy(() => import('@/components/Cup3D'));

const Header = styled.header`
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  align-items: center;
  gap: 12px 32px;

  > img,
  > svg {
    width: clamp(92px, 15vw, 156px);
    height: clamp(104px, 17vw, 176px);
    object-fit: contain;
    color: var(--steel);
  }
  h1 {
    overflow-wrap: anywhere;
    /* a palavra mais comprida do nome cabe numa linha só, mesmo no celular */
    font-size: min(clamp(2.75rem, 9vw, 6rem), calc((100vw - 172px) / (var(--longest) * 0.66)));
    font-weight: 850;
    letter-spacing: -0.04em;
    line-height: 0.95;
  }
  p {
    max-width: 60ch;
    margin: 12px 0 0;
    color: var(--ink-2);
  }
  .about {
    color: var(--ink);
    font-size: var(--text-lg);
    line-height: 1.5;
  }
  /* no celular o resumo precisa da largura toda */
  @media (max-width: 640px) {
    > div:has(.about) {
      display: contents;
    }
    .about,
    .about + p {
      grid-column: 1 / -1;
    }
  }
`;
const Tools = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  margin-top: 24px;
`;
const Section = styled.section`
  margin-top: 56px;
  scroll-margin-top: 80px;

  > h2 {
    margin-bottom: 8px;
  }
  > p {
    max-width: 60ch;
    margin-bottom: 20px;
    color: var(--ink-2);
  }
  > button {
    margin-top: 28px;
  }
`;
const Crests = styled.ol`
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(200px, 1fr));
  gap: 40px 28px;
  margin: 20px 0 0;
  padding: 0;
  list-style: none;

  button {
    display: block;
    width: 100%;
    padding: 0;
    border: 0;
    background: none;
    text-align: left;
  }
  button:hover h3 {
    text-decoration: underline;
  }
  img {
    display: block;
    width: 100%;
    height: 180px;
    object-fit: contain;
  }
  h3 {
    margin: 18px 0 0;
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
  @media (max-width: 560px) {
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
    gap: 32px 16px;

    img {
      height: 130px;
    }
    h3 {
      font-size: var(--text-lg);
    }
    p {
      font-size: var(--text-sm);
    }
  }
`;
const Marks = styled.div`
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 320px), 1fr));
  align-items: start;
  gap: 40px 56px;
  margin-top: 56px;

  dl {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
    margin: 12px 0 0;
  }
  dt,
  dd {
    margin: 0;
    padding: 9px 0;
    border-top: 1px solid var(--line);
    overflow-wrap: anywhere;
  }
  dt {
    padding-right: 12px;
    font-weight: 650;
  }
  dd {
    color: var(--ink-2);
    font-variant-numeric: tabular-nums;
  }
`;
/** A taça sozinha na vitrine, com as mesmas cores do armário. */
const Stage = styled.figure`
  margin: 16px 0 0;

  > div {
    position: relative;
    height: min(380px, 48vh);
    overflow: hidden;
    border-radius: var(--radius-photo);
    background: radial-gradient(60% 55% at 50% 38%, #5d4932, #1a130d);
  }
  img {
    display: block;
    width: 100%;
    height: 100%;
    object-fit: contain;
  }
  figcaption {
    margin-top: 8px;
    color: var(--ink-2);
    font-size: var(--text-sm);
  }
`;

const Dialog = styled(Modal)`
  width: min(560px, calc(100vw - 24px));

  > header {
    display: flex;
    align-items: start;
    gap: 16px;
  }
  > header > div {
    flex: 1;
    min-width: 0;
  }
  > header > button {
    margin: -8px -8px 0 0;
  }
  > header > svg,
  > header > img {
    flex-shrink: 0;
    width: 96px;
    height: 120px;
    object-fit: contain;
  }
  h2 {
    overflow-wrap: anywhere;
    font-size: var(--text-xl);
    line-height: 1.2;
  }
  .when {
    margin: 4px 0 0;
    font-size: var(--text-lg);
    font-weight: 700;
    font-variant-numeric: tabular-nums;
  }
  .story {
    margin: 18px 0 0;
    color: var(--ink);
    line-height: 1.55;
    overflow-wrap: anywhere;
    white-space: pre-line;
  }
  small {
    display: block;
    margin-top: 12px;
    color: var(--ink-2);
    font-size: var(--text-sm);
    overflow-wrap: anywhere;
  }
  h3 {
    margin: 22px 0 10px;
    font-size: var(--text-md);
    font-weight: 700;
  }
  ul {
    display: flex;
    gap: 10px;
    margin: 0;
    padding: 3px;
    overflow-x: auto;
    list-style: none;
  }
  li {
    flex: 0 0 92px;
  }
  li img,
  li span {
    display: block;
    width: 92px;
    height: 115px;
    border-radius: var(--radius-photo);
    background: var(--surface-2);
    object-fit: cover;
  }
  .tools {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    margin-top: 24px;
  }
`;

/** A cor mais viva das camisas pinta a do ídolo que não tem foto, desde que o nome em branco dê leitura. */
function teamColor(shirts: ShirtSummary[]) {
  let best = { score: 0.22, color: '#3f5566' };
  for (const { color } of shirts) {
    if (!color || !/^#[0-9a-f]{6}$/i.test(color)) continue;
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16) / 255);
    const score = Math.max(r, g, b) - Math.min(r, g, b);
    if (score > best.score && 0.3 * r + 0.59 * g + 0.11 * b < 0.45) best = { score, color };
  }
  return best.color;
}

/** 2008, 2009, 2010 e 2013 viram "2008–2010, 2013". */
function spans(years: number[]) {
  const out: [number, number][] = [];
  for (const y of [...years].sort((a, b) => a - b)) {
    const last = out[out.length - 1];
    if (last && y === last[1] + 1) last[1] = y;
    else out.push([y, y]);
  }
  return out.map(([a, b]) => (a === b ? a : `${a}–${b}`)).join(', ');
}

function CupStage({ item }: { item: History }) {
  const { t } = useT();
  const [ready, setReady] = useState(false);
  const win = { name: item.name, level: item.level!, year: item.year };
  return (
    <Stage>
      <div>
        {!ready && <Cup win={win} />}
        <Suspense>
          <Cup3D win={win} onReady={() => setReady(true)} />
        </Suspense>
      </div>
      <figcaption>{t(replicaOf(win) ? 'team.cupReplica' : 'team.cupGeneric')}</figcaption>
    </Stage>
  );
}

function Detail({ item, team, color, onClose, onOpen }: { item: History; team: Team; color: string; onClose: () => void; onOpen: (h: History) => void }) {
  const { t } = useT();
  const when = useWhen();
  const ref = useRef<HTMLDialogElement>(null);
  const { viewAs } = useViewAs();
  const admin = !!useAuth().user?.admin && !viewAs;
  const { confirm } = useFeedback();
  const remove = useDeleteHistory();
  useEffect(() => ref.current?.showModal(), []);
  const key = slug(item.name);
  const shirts = !['trophy', 'moment', 'idol'].includes(item.kind) ? [] : team.shirts.filter((s) => (item.kind !== 'idol' ? s.year === item.year : [s.player, ...s.signers].some((n) => slug(n) === key)));
  const title = item.kind === 'crest' ? t('team.crestOf', { team: team.name }) : item.name;
  async function handleRemove() {
    if (!(await confirm({ message: t('team.confirmRemove', { name: [title, when(item)].filter(Boolean).join(', ') }), confirmLabel: t('common.remove') }))) return;
    remove.mutate(item.id, { onSuccess: () => ref.current?.close() });
  }
  return (
    <Dialog ref={ref} aria-labelledby="history-title" onClose={onClose} onClick={(e) => e.target === ref.current && ref.current?.close()}>
      <header>
        {item.photo ? <img src={api.mediaUrl(item.photo)} alt="" /> : item.kind === 'idol' && <JerseyBack name={item.name} number={item.number} color={color} />}
        <div>
          <h2 id="history-title">
            <Linked text={title} mentions={item.mentions} />
          </h2>
          <p className="when">{when(item)}</p>
        </div>
        <IconButton aria-label={t('common.close')} onClick={() => ref.current?.close()}>
          <CloseIcon />
        </IconButton>
      </header>
      {item.kind === 'trophy' && !item.photo && <CupStage item={item} />}
      {item.text && (
        <p className="story">
          <Linked text={item.text} mentions={item.mentions} />
        </p>
      )}
      <GameOf item={item} team={team} />
      {item.match && <ArchiveRow pieces={team.archive.filter((h) => h.match === item.match)} onOpen={onOpen} />}
      <small>
        <Source item={item} />
        {item.author && (
          <>
            <br />
            {t('team.toldBy')} <Link to={`/pessoas/${item.author.id}`}><u>{item.author.name}</u></Link>
          </>
        )}
      </small>
      {shirts.length > 0 && (
        <>
          <h3>{t(item.kind !== 'idol' ? 'team.shirtsOfYear' : 'team.shirtsOfIdol', { year: item.year ?? '', name: item.name })}</h3>
          <ul>
            {shirts.slice(0, 30).map((s) => (
              <li key={s.id}>
                <Link to={`/camisas/${s.id}`} aria-label={s.name}>
                  {s.thumb ? <img src={api.mediaUrl(s.thumb)} alt="" loading="lazy" /> : <span style={{ background: s.color ?? undefined }} />}
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
      <div className="tools">
        <ButtonLink to={`/times/${team.slug}/contar?corrigir=${item.id}`}>{t(admin ? 'common.edit' : 'team.fix')}</ButtonLink>
        {admin && (
          <Button $variant="danger" disabled={remove.isPending} onClick={handleRemove}>
            {t('common.remove')}
          </Button>
        )}
      </div>
    </Dialog>
  );
}

/** Uma peça do acervo aberta, com as vizinhas a um toque. */
function Piece({ item, team, onClose }: { item: History; team: Team; onClose: () => void }) {
  const { t } = useT();
  const { viewAs } = useViewAs();
  const admin = !!useAuth().user?.admin && !viewAs;
  const { confirm } = useFeedback();
  const remove = useDeleteHistory();
  return (
    <ArchiveReader
      pieces={team.archive.filter((h) => (h.medium === 'edition') === (item.medium === 'edition'))}
      start={item.id}
      onClose={onClose}
      tools={(h, close) => (
        <>
          <ButtonLink to={`/times/${team.slug}/contar?corrigir=${h.id}`}>{t(admin ? 'common.edit' : 'team.fix')}</ButtonLink>
          {admin && (
            <Button
              $variant="danger"
              disabled={remove.isPending}
              onClick={async () => {
                if (await confirm({ message: t('team.confirmRemove', { name: h.name }), confirmLabel: t('common.remove') })) remove.mutate(h.id, { onSuccess: close });
              }}
            >
              {t('common.remove')}
            </Button>
          )}
        </>
      )}
    />
  );
}

function MarkList({ title, marks }: { title: string; marks: TeamMark[] }) {
  if (!marks.length) return null;
  return (
    <section>
      <h2>{title}</h2>
      <dl>
        {marks.map((m) => (
          <div key={m.slug} style={{ display: 'contents' }}>
            <dt>{m.name}</dt>
            <dd>{spans(m.years)}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

const FEW = 12;

/** De um time para outro a página recomeça: o que estava aberto era do time de antes. */
export function TeamPage() {
  const key = useParams().slug!;
  return <Page key={key} team={key} />;
}

function Page({ team: key }: { team: string }) {
  const { t } = useT();
  const when = useWhen();
  const query = useTeam(key);
  const proposals = useProposals().data;
  const [open, setOpen] = useState<History | null>(null);
  const [all, setAll] = useState(false);
  const { hash } = useLocation();
  const team = query.data;
  useTitle(team?.name ?? t('team.all'));
  const color = useMemo(() => teamColor(team?.shirts ?? []), [team]);
  const ready = !!team;
  // a linha do tempo manda direto para os escudos
  useEffect(() => {
    if (ready && hash) document.getElementById(hash.slice(1))?.scrollIntoView();
  }, [ready, hash]);
  if (query.isError) return <ErrorState error={query.error} onRetry={query.refetch} />;
  if (!team) return <Loading />;

  const crest = team.crests[team.crests.length - 1];
  const summary = team.facts.find((f) => f.topic === 'summary');
  const years = team.shirts.map((s) => s.year).filter((y): y is number => !!y);
  const facts = [
    team.shirtCount > 0 && t(team.shirtCount === 1 ? 'team.shirt' : 'team.shirts', { n: team.shirtCount }),
    team.collectors > 0 && t(team.collectors === 1 ? 'team.collector' : 'team.collectors', { n: team.collectors }),
    years.length > 1 && t('team.span', { from: Math.min(...years), to: Math.max(...years) }),
  ].filter(Boolean);
  const covers = team.archive.filter((h) => h.medium === 'edition');
  const papers = team.archive.filter((h) => h.medium !== 'edition');
  const waiting = proposals?.waiting.length ?? 0;
  const tell = (kind: string) => `/times/${team.slug}/contar?tipo=${kind}`;
  return (
    <>
      <Header>
        {crest?.photo ? <img src={api.mediaUrl(crest.photo)} alt="" /> : <ShieldIcon />}
        <div>
          <h1 style={{ '--longest': Math.max(...team.name.split(' ').map((word) => word.length)) } as React.CSSProperties}>{team.name}</h1>
          {summary && (
            <p className="about">
              <Linked text={summary.text} mentions={summary.mentions} />
            </p>
          )}
          {facts.length > 0 && <p>{facts.join(', ')}</p>}
        </div>
      </Header>
      <Tools>
        <ButtonLink $variant="solid" to={`/times/${team.slug}/contar`}>
          {t('team.tell')}
        </ButtonLink>
        {(waiting > 0 || !!proposals?.mine.length) && <ButtonLink to="/historia">{waiting ? t('team.waiting', { n: waiting }) : t('team.mine')}</ButtonLink>}
      </Tools>
      <ClubFile facts={team.facts} onOpen={setOpen} />
      <Chapters chapters={team.chapters} onOpen={setOpen} />

      {team.trophies.length > 0 ? (
        <TrophyRoom trophies={team.trophies} onOpen={setOpen} />
      ) : (
        <Section>
          <h2>{t('team.trophies')}</h2>
          <p>{t('team.noTrophies')}</p>
          <ButtonLink to={tell('trophy')}>{t('team.addTrophy')}</ButtonLink>
        </Section>
      )}

      <Timeline team={team} onOpen={setOpen} />
      <HistoricMatches matches={team.matches} team={team.slug} />

      {papers.length > 0 && (
        <Section id="acervo">
          <h2>{t('archive.title')}</h2>
          <p>{t('archive.intro')}</p>
          <ArchiveWall pieces={papers} onOpen={setOpen} />
        </Section>
      )}
      {covers.length > 0 && (
        <Section id="capas">
          <h2>{t('archive.covers')}</h2>
          <p>{t('archive.coversIntro')}</p>
          <ArchiveWall pieces={covers} onOpen={setOpen} />
        </Section>
      )}

      <Section id="idolos">
        <h2>{t('team.idols')}</h2>
        {team.idols.length > 0 ? (
          <IdolShelf idols={team.idols} color={color} onOpen={setOpen} />
        ) : (
          <>
            <p>{t('team.noIdols')}</p>
            <ButtonLink to={tell('idol')}>{t('team.addIdol')}</ButtonLink>
          </>
        )}
      </Section>

      <Coaches coaches={team.coaches} onOpen={setOpen} />
      <Stadiums stadiums={team.stadiums} onOpen={setOpen} />

      <Section id="escudos">
        <h2>{t('crests.title')}</h2>
        {team.crests.length > 0 ? (
          <Crests>
            {team.crests.map((c) => (
              <li key={c.id}>
                <button onClick={() => setOpen(c)}>
                  <img src={api.mediaUrl(c.photo!)} alt={t('crests.alt', { team: team.name, when: when(c) })} loading="lazy" />
                  <h3>{when(c)}</h3>
                </button>
                {c.text && (
                  <p>
                    <Linked text={c.text} mentions={c.mentions} />
                  </p>
                )}
              </li>
            ))}
          </Crests>
        ) : (
          <>
            <p>{t('team.noCrests')}</p>
            <ButtonLink to={tell('crest')}>{t('team.addCrest')}</ButtonLink>
          </>
        )}
      </Section>

      {(team.makers.length > 0 || team.sponsors.length > 0) && (
        <Marks>
          <MarkList title={t('team.makers')} marks={team.makers} />
          <MarkList title={t('record.sponsors')} marks={team.sponsors} />
        </Marks>
      )}

      {team.shirts.length > 0 && (
        <Section>
          <h2>{t('team.collection')}</h2>
          <p>{t('team.collectionHint')}</p>
          <ShirtRail shirts={all ? team.shirts : team.shirts.slice(0, FEW)} />
          {!all && team.shirts.length > FEW && <Button onClick={() => setAll(true)}>{t('team.seeAll', { n: team.shirts.length })}</Button>}
        </Section>
      )}
      <Missing team={team} />
      {open && (open.kind === 'archive' ? <Piece key={open.id} item={open} team={team} onClose={() => setOpen(null)} /> : <Detail key={open.id} item={open} team={team} color={color} onClose={() => setOpen(null)} onOpen={setOpen} />)}
    </>
  );
}
