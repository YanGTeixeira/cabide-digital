import { lazy, Suspense, useMemo } from 'react';
import { Link, Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import styled from 'styled-components';
import type { PublicUser, Reputation, Relationship, ShirtSummary } from '@/types';
import * as api from '@/utils/api';
import { slug, splitList } from '@/utils/format';
import { BADGES, computeLevel, computeXP } from '@/utils/shirtHelpers';
import { useUser } from '@/contexts/AuthContext';
import { useT } from '@/contexts/LocaleContext';
import { useViewAs } from '@/contexts/ViewAsContext';
import { useMyShirts } from '@/hooks/shirts';
import { Avatar, Button, ButtonLink, EmptyState, ErrorState, FilterButton, Loading, Panel } from '@/components/ui';
import { BADGE_ICONS, LockIcon } from '@/components/icons';
import { FriendActions } from '@/components/FriendActions';
import { RoomDoors } from '@/components/RoomDoors';
import { ShirtRail } from '@/components/ShirtRail';

const Wardrobe = lazy(() => import('@/components/Wardrobe'));

const Header = styled.header`
  display: grid;
  grid-template-columns: auto 1fr;
  gap: 8px 24px;
  margin-bottom: 40px;

  > div {
    display: grid;
    gap: 8px;
    align-content: center;
  }
  p {
    max-width: 65ch;
    overflow-wrap: anywhere;
    white-space: pre-line;
  }
  .quiet {
    color: var(--ink-2);
  }
  @media (max-width: 560px) {
    grid-template-columns: 1fr;
  }
`;
const Actions = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  margin-top: 8px;
`;
const Paths = styled.nav`
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  margin-bottom: 32px;
`;
const Layout = styled.div`
  display: grid;
  grid-template-columns: minmax(0, 1fr) 300px;
  align-items: start;
  gap: 40px;

  @media (max-width: 980px) {
    grid-template-columns: minmax(0, 1fr);
  }
  /* o guarda-roupa ocupa a largura toda e os números descem */
  &[data-wide] {
    grid-template-columns: minmax(0, 1fr);
  }
  h2 {
    margin-bottom: 16px;
  }
`;
const Side = styled.aside`
  display: grid;
  gap: 16px;

  [data-wide] > & {
    grid-template-columns: repeat(auto-fit, minmax(260px, 1fr));
    align-items: start;
  }
`;
const SectionHead = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px 16px;
  margin-bottom: 16px;

  h2 {
    margin: 0;
  }
  div {
    display: flex;
    gap: 4px;
  }
`;
const Track = styled.div`
  display: flex;
  height: 7px;
  margin: 8px 0 4px;
  overflow: hidden;
  border-radius: 4px;
  background: var(--surface-2);

  span {
    background: var(--accent-text);
  }
`;
const Line = styled.div`
  display: flex;
  align-items: center;
  gap: 10px;
  min-height: 34px;

  b {
    margin-left: auto;
    font-variant-numeric: tabular-nums;
  }
  i {
    width: 10px;
    height: 10px;
    border-radius: 2px;
  }
`;
const Heat = styled.div`
  display: grid;
  grid-template-rows: repeat(7, 1fr);
  grid-auto-columns: 1fr;
  grid-auto-flow: column;
  gap: 3px;

  span {
    aspect-ratio: 1;
    border-radius: 2px;
    background: var(--surface-2);
  }
  span[data-n] {
    background: var(--accent-text);
  }
  span[data-n='1'] {
    opacity: 0.5;
  }
  span[data-n='2'] {
    opacity: 0.75;
  }
`;

const STATUS = [
  ['colecao', 'var(--accent-text)'],
  ['venda', 'var(--sale)'],
  ['troca', 'var(--trade)'],
] as const;
const DAYS = 98;

function Stats({ shirts }: { shirts: ShirtSummary[] }) {
  const { t, locale } = useT();
  const stats = useMemo(() => {
    const teams = new Map<string, number>();
    const perDay = new Map<string, number>();
    for (const s of shirts) {
      if (s.team) teams.set(s.team, (teams.get(s.team) ?? 0) + 1);
      const day = new Date(s.createdAt).toDateString();
      perDay.set(day, (perDay.get(day) ?? 0) + 1);
    }
    const days = Array.from({ length: DAYS }, (_, i) => {
      const date = new Date();
      date.setDate(date.getDate() - (DAYS - 1 - i));
      return { date, count: perDay.get(date.toDateString()) ?? 0 };
    });
    return { days, topTeams: [...teams].sort((a, b) => b[1] - a[1]).slice(0, 5), ...computeLevel(computeXP(shirts)) };
  }, [shirts]);

  return (
    <Side>
      <Panel>
        <h2>{t('profile.widget.levelLabel', { level: stats.level })}</h2>
        <Track>
          <span style={{ width: `${(stats.into / stats.needed) * 100}%` }} />
        </Track>
        {t('profile.widget.xp', { into: stats.into, needed: stats.needed })}
      </Panel>
      {shirts.length > 0 && (
        <Panel>
          <h2>{t('profile.widget.distribution')}</h2>
          <Track>
            {STATUS.map(([status, color]) => (
              <span key={status} style={{ background: color, flex: shirts.filter((s) => s.status === status).length }} />
            ))}
          </Track>
          {STATUS.map(([status, color]) => (
            <Line key={status}>
              <i style={{ background: color }} />
              {t(`status.${status}`)}
              <b>{shirts.filter((s) => s.status === status).length}</b>
            </Line>
          ))}
        </Panel>
      )}
      {stats.topTeams.length > 0 && (
        <Panel>
          <h2>{t('profile.widget.topTeams')}</h2>
          {stats.topTeams.map(([team, count]) => (
            <Line key={team}>
              <Link to={`/times/${slug(team)}`}>
                <u>{team}</u>
              </Link>
              <b>{count}</b>
            </Line>
          ))}
        </Panel>
      )}
      <Panel>
        <h2>{t('profile.widget.badges')}</h2>
        {BADGES.map((badge) => {
          const unlocked = badge.check(shirts);
          const Icon = unlocked ? BADGE_ICONS[badge.icon] : LockIcon;
          return (
            <Line key={badge.id} style={{ color: unlocked ? 'var(--accent-text)' : 'var(--ink-3)', fontWeight: unlocked ? 650 : 400 }}>
              <Icon size={18} />
              {t(`badge.${badge.id}`)}
            </Line>
          );
        })}
      </Panel>
      <Panel>
        <h2>{t('profile.widget.activity')}</h2>
        <Heat aria-hidden>
          {stats.days.map(({ date, count }) => (
            <span key={date.getTime()} data-n={count ? Math.min(count, 3) : undefined} title={`${date.toLocaleDateString(locale)}: ${count}`} />
          ))}
        </Heat>
      </Panel>
    </Side>
  );
}

function Profile({ user, relationship, shirts, reputation }: { user: PublicUser; relationship: Relationship; shirts: ShirtSummary[]; reputation?: Reputation }) {
  const { t } = useT();
  const { see } = useViewAs();
  const navigate = useNavigate();
  // na URL, pra voltar do detalhe da camisa pro mesmo modo
  const [params, setParams] = useSearchParams();
  const wardrobe = params.get('modo') === 'guarda-roupa' && shirts.length > 0;
  const isSelf = relationship === 'self';
  const facts = [user.age && t('profile.metaAge', { age: user.age }), user.location].filter(Boolean).join(', ');
  const teams = splitList(user.teams).join(', ');
  const bio = user.bio || (isSelf ? t('profile.bioPlaceholder') : '');
  return (
    <>
      <Header>
        <Avatar person={user} size={112} />
        <div>
          <h1>{user.name}</h1>
          {facts && <p className="quiet">{facts}</p>}
          {bio && <p>{bio}</p>}
          {teams && <p className="quiet">{teams}</p>}
          {!!reputation?.deals && <p>{[t('deal.reputation', { count: reputation.deals }), reputation.ratings > 0 && t('deal.ratings', { good: reputation.good, total: reputation.ratings })].filter(Boolean).join(' ')}</p>}
          <Actions>
            {isSelf ? (
              <>
                <ButtonLink to="/perfil/editar">{t('profile.editProfile')}</ButtonLink>
                <Button
                  onClick={() => {
                    see('public');
                    navigate(`/pessoas/${user.id}`);
                  }}
                >
                  {t('viewAs.start')}
                </Button>
              </>
            ) : (
              <>
                <FriendActions person={user} relationship={relationship} />
                <ButtonLink to={`/mensagens/${user.id}`}>{t('messages.sendMessage')}</ButtonLink>
              </>
            )}
          </Actions>
        </div>
      </Header>
      {(shirts.length > 0 || isSelf) && (
        <Paths aria-label={t('rooms.museumOf', { name: user.name })}>
          {shirts.length > 0 && <ButtonLink to={`/pessoas/${user.id}/linha-do-tempo`}>{t('timeline.title')}</ButtonLink>}
          <ButtonLink to={`/pessoas/${user.id}/patrocinadores`}>{t('record.sponsors')}</ButtonLink>
          <ButtonLink to={`/pessoas/${user.id}/procuradas`}>{t('wishes.title')}</ButtonLink>
        </Paths>
      )}
      <RoomDoors owner={user.id} own={isSelf} canCreate={shirts.length > 0} />
      <Layout data-wide={wardrobe || undefined}>
        <section>
          <SectionHead>
            <h2>
              {t('profile.collection')} ({shirts.length})
            </h2>
            {shirts.length > 0 && (
              <div role="group" aria-label={t('wardrobe.view')}>
                <FilterButton aria-pressed={!wardrobe} onClick={() => setParams({}, { replace: true })}>
                  {t('wardrobe.grid')}
                </FilterButton>
                <FilterButton aria-pressed={wardrobe} onClick={() => setParams({ modo: 'guarda-roupa' }, { replace: true })}>
                  {t('wardrobe.mode')}
                </FilterButton>
              </div>
            )}
          </SectionHead>
          {wardrobe ? (
            <Suspense fallback={<Loading />}>
              <Wardrobe shirts={shirts} />
            </Suspense>
          ) : shirts.length ? (
            <ShirtRail shirts={shirts} />
          ) : (
            <EmptyState>{t('profile.noShirts')}</EmptyState>
          )}
        </section>
        <Stats shirts={shirts} />
      </Layout>
    </>
  );
}

function OwnProfile() {
  const user = useUser();
  const shirts = useMyShirts();
  if (shirts.isPending) return <Loading />;
  if (shirts.isError) return <ErrorState error={shirts.error} onRetry={shirts.refetch} />;
  return <Profile user={user} relationship="self" shirts={shirts.data} />;
}

function OtherProfile({ id }: { id: string }) {
  const user = useQuery({ queryKey: ['user', id], queryFn: () => api.fetchUser(id) });
  const shirts = useQuery({ queryKey: ['userShirts', id], queryFn: () => api.fetchUserShirts(id), select: (d) => d.shirts });
  if (user.isError) return <ErrorState error={user.error} onRetry={user.refetch} />;
  if (shirts.isError) return <ErrorState error={shirts.error} onRetry={shirts.refetch} />;
  if (!user.data || !shirts.data) return <Loading />;
  return <Profile user={user.data.user} relationship={user.data.relationship} reputation={user.data.reputation} shirts={shirts.data} />;
}

export function ProfilePage() {
  const me = useUser();
  const { id } = useParams();
  const { viewAs } = useViewAs();
  // na prévia, a própria pessoa se vê pelo endereço que os outros usam
  if (viewAs) return id ? <OtherProfile key={id} id={id} /> : <Navigate to={`/pessoas/${me.id}`} replace />;
  if (!id) return <OwnProfile />;
  if (id === me.id) return <Navigate to="/perfil" replace />;
  return <OtherProfile key={id} id={id} />;
}
