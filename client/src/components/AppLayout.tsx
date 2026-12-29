import { Suspense, useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, ScrollRestoration, useLocation } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import styled from 'styled-components';
import * as api from '@/utils/api';
import { LOCALES } from '@/i18n/translations';
import { useAuth, useUser } from '@/contexts/AuthContext';
import { useT } from '@/contexts/LocaleContext';
import { Avatar, ButtonLink, Loading } from '@/components/ui';
import { useDealCount } from '@/components/TalkTabs';
import { ViewAsBar } from '@/components/ViewAsBar';
import { BellIcon, BuildingIcon, ChatIcon, HangerIcon, LayersIcon, FlagIcon, LogOutIcon, PlusIcon, ShirtIcon, UserIcon, UsersIcon, ShieldIcon } from '@/components/icons';

const Bar = styled.header`
  position: sticky;
  top: 0;
  z-index: 50;
  background: var(--bg);
  border-bottom: 1px solid var(--line);

  > div {
    display: flex;
    align-items: center;
    gap: 24px;
    max-width: 1240px;
    height: var(--nav-height);
    margin: 0 auto;
    padding: 0 24px;
  }
  @media (max-width: 820px) {
    > div {
      gap: 8px;
      padding: 0 16px;
    }
  }
`;
const Brand = styled(Link)`
  display: flex;
  align-items: center;
  gap: 9px;
  margin-right: auto;
  font-size: var(--text-lg);
  font-stretch: 118%;
  font-weight: 750;
  letter-spacing: -0.01em;
  white-space: nowrap;

  svg {
    color: var(--accent-text);
  }
`;
const Tabs = styled.nav`
  display: flex;
  gap: 4px;

  @media (max-width: 820px) {
    position: fixed;
    inset: auto 0 0;
    justify-content: space-around;
    padding: 4px 4px calc(4px + env(safe-area-inset-bottom));
    background: var(--surface);
    border-top: 1px solid var(--line);
  }
`;
const Tab = styled(NavLink)`
  position: relative;
  display: flex;
  align-items: center;
  gap: 8px;
  height: 42px;
  padding: 0 13px;
  border-radius: var(--radius);
  color: var(--ink-2);
  font-weight: 600;

  svg {
    display: none;
  }
  &:hover {
    background: var(--surface-2);
  }
  &.active {
    color: var(--accent-text);
  }
  @media (max-width: 820px) {
    flex: 1;
    flex-direction: column;
    justify-content: center;
    gap: 3px;
    height: 52px;
    padding: 0;
    font-size: 0.6875rem;

    svg {
      display: block;
    }
  }
  /* seis nomes lado a lado num telefone estreito */
  @media (max-width: 400px) {
    font-size: 0.625rem;
  }
`;
const Badge = styled.span`
  min-width: 19px;
  padding: 0 5px;
  border-radius: 10px;
  background: var(--accent);
  color: var(--on-accent);
  font-size: 0.6875rem;
  font-weight: 700;
  line-height: 19px;
  text-align: center;

  @media (max-width: 820px) {
    position: absolute;
    top: 1px;
    left: calc(50% + 6px);
  }
`;
const AddLink = styled(ButtonLink)`
  @media (max-width: 960px) {
    width: 42px;
    padding: 0;
    span {
      display: none;
    }
  }
`;
const Bell = styled(NavLink)`
  position: relative;
  display: grid;
  flex: none;
  place-items: center;
  width: 42px;
  height: 42px;
  border-radius: 50%;
  color: var(--ink-2);

  &:hover {
    background: var(--surface-2);
  }
  &.active {
    color: var(--accent-text);
  }
  ${Badge} {
    position: absolute;
    top: 1px;
    left: 22px;
  }
`;
const Account = styled.div`
  position: relative;

  > button {
    position: relative;
    display: grid;
    padding: 0;
    border: 0;
    border-radius: 50%;
    background: none;
  }
  > button ${Badge} {
    position: absolute;
    top: -4px;
    left: 24px;
  }
  a ${Badge} {
    position: static;
    margin-left: auto;
  }
`;
const Menu = styled.div`
  position: absolute;
  top: calc(100% + 10px);
  right: 0;
  display: grid;
  gap: 4px;
  width: 250px;
  padding: 10px;
  border: 1px solid var(--line);
  border-radius: var(--radius-lg);
  background: var(--surface);
  box-shadow: var(--shadow);

  > a,
  > button {
    display: flex;
    align-items: center;
    gap: 10px;
    min-height: 42px;
    padding: 0 10px;
    border: 0;
    border-radius: var(--radius);
    background: none;
    font-weight: 600;
    &:hover {
      background: var(--surface-2);
    }
  }
  > p {
    padding: 4px 10px 8px;
    overflow: hidden;
    color: var(--ink-2);
    font-size: var(--text-sm);
    text-overflow: ellipsis;
  }
  > label {
    display: flex;
    align-items: center;
    justify-content: space-between;
    min-height: 42px;
    padding: 0 10px;
  }
  select {
    min-height: 34px;
    border: 1px solid var(--steel);
    border-radius: var(--radius);
    background: var(--surface);
  }
`;
const Main = styled.main`
  max-width: 1240px;
  margin: 0 auto;
  padding: 32px 24px 80px;

  @media (max-width: 820px) {
    padding: 20px 16px calc(var(--nav-height) + 48px + env(safe-area-inset-bottom));
  }
`;

function AccountMenu() {
  const user = useUser();
  const { logout } = useAuth();
  const { t, locale, setLocale } = useT();
  const [open, setOpen] = useState(false);
  const reports = useQuery({ queryKey: ['reports'], queryFn: api.fetchReports, enabled: user.admin, refetchInterval: 60_000 }).data?.reports.length ?? 0;
  const ref = useRef<HTMLDivElement>(null);
  const { pathname } = useLocation();

  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    if (!open) return;
    const onPointer = (e: PointerEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('pointerdown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <Account ref={ref}>
      <button onClick={() => setOpen(!open)} aria-expanded={open} aria-label={reports ? `${t('nav.account')}. ${t('report.many')}: ${reports}` : t('nav.account')}>
        <Avatar person={user} size={38} />
        {reports > 0 && <Badge>{reports}</Badge>}
      </button>
      {open && (
        <Menu>
          <p>{user.email}</p>
          <Link to="/perfil">
            <UserIcon size={18} />
            {t('nav.profile')}
          </Link>
          {user.admin && (
            <Link to="/denuncias">
              <FlagIcon size={18} />
              {t('report.many')}
              {reports > 0 && <Badge>{reports}</Badge>}
            </Link>
          )}
          <label>
            {t('nav.language')}
            <select value={locale} onChange={(e) => setLocale(e.target.value as typeof locale)}>
              {LOCALES.map((l) => (
                <option key={l.code} value={l.code}>
                  {l.label}
                </option>
              ))}
            </select>
          </label>
          <button onClick={logout}>
            <LogOutIcon size={18} />
            {t('nav.logout')}
          </button>
        </Menu>
      )}
    </Account>
  );
}

export function AppLayout() {
  const { t } = useT();
  const unread = useQuery({ queryKey: ['unread'], queryFn: api.fetchUnreadCount, refetchInterval: 15_000 });
  const deals = useDealCount();
  const { pathname } = useLocation();
  const notices = useQuery({ queryKey: ['noticeCount'], queryFn: api.fetchNoticeCount, refetchInterval: 30_000 });
  const friends = useQuery({ queryKey: ['friends'], queryFn: api.fetchFriends, refetchInterval: 60_000 });
  const proposals = useQuery({ queryKey: ['proposals'], queryFn: api.fetchProposals, enabled: useUser().admin, refetchInterval: 60_000 });
  const tabs = [
    { to: '/colecao', label: t('nav.collection'), Icon: ShirtIcon },
    { to: '/perfil', label: t('nav.museum'), Icon: BuildingIcon },
    { to: '/times', label: t('team.all'), Icon: ShieldIcon, count: proposals.data?.waiting.length },
    { to: '/comunidade', label: t('nav.feed'), Icon: LayersIcon },
    { to: '/mensagens', label: t('nav.messages'), Icon: ChatIcon, count: (unread.data?.count ?? 0) + (deals.data?.count ?? 0) },
    { to: '/amigos', label: t('nav.friends'), Icon: UsersIcon, count: friends.data?.incoming.length },
  ];
  return (
    <>
      <Bar>
        <div>
          <Brand to="/colecao">
            <HangerIcon size={26} />
            {t('app.name')}
          </Brand>
          <Tabs>
            {tabs.map(({ to, label, Icon, count }) => (
              <Tab key={to} to={to} className={to === '/mensagens' && pathname.startsWith('/negoci') ? 'active' : undefined}>
                <Icon size={21} />
                {label}
                {!!count && <Badge>{count > 99 ? '99+' : count}</Badge>}
              </Tab>
            ))}
          </Tabs>
          <AddLink to="/camisas/nova" $variant="solid" aria-label={t('nav.addShirt')}>
            <PlusIcon size={18} />
            <span>{t('nav.addShirt')}</span>
          </AddLink>
          <Bell to="/avisos" aria-label={notices.data?.count ? t('notices.new', { count: notices.data.count }) : t('notices.title')}>
            <BellIcon size={22} />
            {!!notices.data?.count && <Badge>{notices.data.count > 99 ? '99+' : notices.data.count}</Badge>}
          </Bell>
          <AccountMenu />
        </div>
      </Bar>
      <ViewAsBar />
      <Main>
        <Suspense fallback={<Loading />}>
          <Outlet />
        </Suspense>
      </Main>
      <ScrollRestoration />
    </>
  );
}

/** O site para quem não entrou: tudo que é público, e o login à mão para quem quiser. */
export function GuestLayout() {
  const { t } = useT();
  const { pathname, search } = useLocation();
  return (
    <>
      <Bar>
        <div>
          <Brand to="/comunidade">
            <HangerIcon size={26} />
            {t('app.name')}
          </Brand>
          <Tabs>
            <Tab to="/comunidade">
              <LayersIcon size={21} />
              {t('nav.feed')}
            </Tab>
            <Tab to="/times">
              <ShieldIcon size={21} />
              {t('team.all')}
            </Tab>
          </Tabs>
          <ButtonLink to="/entrar" state={{ from: pathname + search }}>
            {t('auth.login')}
          </ButtonLink>
        </div>
      </Bar>
      <Main>
        <Suspense fallback={<Loading />}>
          <Outlet />
        </Suspense>
      </Main>
      <ScrollRestoration />
    </>
  );
}
