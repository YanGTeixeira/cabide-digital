import { lazy, Suspense, useMemo } from 'react';
import { Link, Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import styled from 'styled-components';
import type { PublicUser, Relationship, ShirtSummary } from '@/types';
import * as api from '@/utils/api';
import { slug, splitList } from '@/utils/format';
import { BADGES, computeLevel, computeXP } from '@/utils/shirtHelpers';
import { useAuth, useUser } from '@/contexts/AuthContext';
import { useT } from '@/contexts/LocaleContext';
import { useViewAs } from '@/contexts/ViewAsContext';
import { useRooms } from '@/hooks/rooms';
import { BlockButton } from '@/components/BlockButton';
import { ReportButton } from '@/components/ReportButton';
import { useMyShirts } from '@/hooks/shirts';
import { Avatar, Button, ButtonLink, EmptyState, ErrorState, FilterButton, Loading, Panel } from '@/components/ui';
import { BADGE_ICONS, LockIcon } from '@/components/icons';
import { FriendActions } from '@/components/FriendActions';
import { ProfilePosts } from '@/components/ProfilePosts';
import { RoomDoors } from '@/components/RoomDoors';
import { ShirtRail } from '@/components/ShirtRail';

const Wardrobe = lazy(() => import('@/components/Wardrobe'));

const Header = styled.header`
  display: grid;
  grid-template: 'photo name actions' auto 'photo about about' 1fr / auto minmax(0, 1fr) auto;
  gap: 10px 28px;
  margin-bottom: 28px;

  .photo {
    grid-area: photo;
  }
  .name {
    grid-area: name;
    align-self: center;
  }
  h1 {
    overflow-wrap: anywhere;
    line-height: 1.1;
  }
  .about {
    display: grid;
    grid-area: about;
    gap: 10px;
    align-content: start;
  }
  p {
    max-width: 65ch;
    overflow-wrap: anywhere;
    white-space: pre-line;
  }
  .quiet {
    color: var(--ink-2);
  }
  .name .quiet {
    margin-top: 6px;
  }
  @media (max-width: 720px) {
    grid-template: 'photo name' auto 'about about' auto 'actions actions' auto / auto minmax(0, 1fr);
    gap: 14px 16px;

    .photo > span {
      width: 84px;
      height: 84px;
    }
  }
`;
const Counts = styled.ul`
  display: flex;
  flex-wrap: wrap;
  gap: 4px 22px;
  margin: 0;
  padding: 0;
  list-style: none;
  color: var(--ink-2);

  b {
    color: var(--ink);
    font-size: var(--text-lg);
    font-variant-numeric: tabular-nums;
  }
`;
const Actions = styled.div`
  display: flex;
  grid-area: actions;
  flex-wrap: wrap;
  align-self: center;
  gap: 10px;
`;
/** Tudo que o perfil tem, numa fila só; no telefone ela corre para o lado. */
const Paths = styled.nav`
  display: flex;
  gap: 26px;
  margin-bottom: 32px;
  overflow-x: auto;
  border-bottom: 1px solid var(--line);
  scrollbar-width: none;

  a {
    flex-shrink: 0;
    padding: 11px 0;
    border-bottom: 3px solid transparent;
    color: var(--ink-2);
    font-weight: 600;
  }
  a:hover {
    color: var(--ink);
  }
  a:focus-visible {
    outline-offset: -2px;
  }
  a[aria-current] {
    border-color: var(--accent-text);
    color: var(--ink);
  }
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

function Profile({ user, relationship, shirts }: { user: PublicUser; relationship: Relationship; shirts: ShirtSummary[] }) {
  const { t } = useT();
  const { see } = useViewAs();
  const navigate = useNavigate();
  // na URL, pra voltar do detalhe da camisa pro mesmo modo
  const [params, setParams] = useSearchParams();
  const wardrobe = params.get('modo') === 'guarda-roupa' && shirts.length > 0;
  const isSelf = relationship === 'self';
  const showPosts = params.get('ver') === 'publicacoes';
  const rooms = useRooms(user.id).data?.length ?? 0;
  const extra = useQuery({ queryKey: ['user', user.id], queryFn: () => api.fetchUser(user.id) }).data;
  const reputation = extra?.reputation;
  const counts = [
    [shirts.length, 'shirts'],
    [rooms, 'rooms'],
    [extra?.counts.friends ?? 0, 'friends'],
    [reputation?.deals ?? 0, 'deals'],
  ] as const;
  const teams = splitList(user.teams).join(', ');
  const facts = [user.age && t('profile.metaAge', { age: user.age }), user.location, teams].filter(Boolean).join(', ');
  const bio = user.bio || (isSelf ? t('profile.bioPlaceholder') : '');
  const posts = extra?.counts.posts ?? 0;
  const museum = (
    <>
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
  return (
    <>
      <Header>
        <div className="photo">
          <Avatar person={user} size={128} />
        </div>
        <div className="name">
          <h1>{user.name}</h1>
          {facts && <p className="quiet">{facts}</p>}
        </div>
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
              <ReportButton kind="person" target={user.id} />
              <BlockButton person={user} blocked={false} />
            </>
          )}
        </Actions>
        <div className="about">
          <Counts>
            {counts.map(
              ([n, key]) =>
                n > 0 && (
                  <li key={key}>
                    <b>{n}</b> {t(n === 1 ? `profile.countOne.${key}` : `profile.count.${key}`)}
                  </li>
                )
            )}
          </Counts>
          {bio && <p>{bio}</p>}
          {!!reputation?.ratings && <p className="quiet">{t('deal.ratings', { good: reputation.good, total: reputation.ratings })}</p>}
        </div>
      </Header>
      {(shirts.length > 0 || posts > 0 || isSelf) && (
        <Paths aria-label={t('rooms.museumOf', { name: user.name })}>
          <Link to="?" replace aria-current={showPosts ? undefined : 'page'}>
            {t('nav.museum')}
          </Link>
          {(posts > 0 || isSelf || showPosts) && (
            <Link to="?ver=publicacoes" replace aria-current={showPosts ? 'page' : undefined}>
              {t('post.many')}
            </Link>
          )}
          {shirts.length > 0 && <Link to={`/pessoas/${user.id}/linha-do-tempo`}>{t('timeline.title')}</Link>}
          <Link to={`/pessoas/${user.id}/patrocinadores`}>{t('record.sponsors')}</Link>
          <Link to={`/pessoas/${user.id}/procuradas`}>{t('wishes.title')}</Link>
        </Paths>
      )}
      {showPosts ? <ProfilePosts owner={user.id} own={isSelf} /> : museum}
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
  const { t } = useT();
  const user = useQuery({ queryKey: ['user', id], queryFn: () => api.fetchUser(id) });
  const shirts = useQuery({ queryKey: ['userShirts', id], queryFn: () => api.fetchUserShirts(id), select: (d) => d.shirts });
  if (user.isError) return <ErrorState error={user.error} onRetry={user.refetch} />;
  if (shirts.isError) return <ErrorState error={shirts.error} onRetry={shirts.refetch} />;
  if (!user.data || !shirts.data) return <Loading />;
  if (user.data.blocked)
    return <EmptyState action={<BlockButton person={user.data.user} blocked />}>{t('block.isBlocked', { name: user.data.user.name })}</EmptyState>;
  return <Profile user={user.data.user} relationship={user.data.relationship} shirts={shirts.data} />;
}

export function ProfilePage() {
  const { user: me } = useAuth();
  const { id } = useParams();
  const { viewAs } = useViewAs();
  // na prévia, a própria pessoa se vê pelo endereço que os outros usam
  if (viewAs) return id ? <OtherProfile key={id} id={id} /> : <Navigate to={`/pessoas/${me?.id}`} replace />;
  if (!id) return <OwnProfile />;
  if (id === me?.id) return <Navigate to="/perfil" replace />;
  return <OtherProfile key={id} id={id} />;
}
