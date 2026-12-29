import { lazy } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createBrowserRouter, Navigate, RouterProvider, useLocation } from 'react-router-dom';
import { ApiError } from '@/utils/api';
import { AuthProvider, useAuth } from '@/contexts/AuthContext';
import { FeedbackProvider } from '@/contexts/FeedbackContext';
import { LocaleProvider } from '@/contexts/LocaleContext';
import { ViewAsProvider } from '@/contexts/ViewAsContext';
import { AppLayout, GuestLayout } from '@/components/AppLayout';
import { ErrorState, Loading } from '@/components/ui';
import { RecoveryCode } from '@/components/RecoveryCode';
import { Crash } from '@/components/Crash';
import { AuthPage } from '@/pages/AuthPage';
import { CollectionPage } from '@/pages/CollectionPage';

// cada tela só é baixada quando alguém entra nela; a coleção é a primeira e vem junto
const MatchSheetPage = lazy(() => import('@/pages/MatchSheetPage').then((m) => ({ default: m.MatchSheetPage })));
const MatchPage = lazy(() => import('@/pages/MatchPage').then((m) => ({ default: m.MatchPage })));
const FeedPage = lazy(() => import('@/pages/FeedPage').then((m) => ({ default: m.FeedPage })));
const PostPage = lazy(() => import('@/pages/PostPage').then((m) => ({ default: m.PostPage })));
const FriendsPage = lazy(() => import('@/pages/FriendsPage').then((m) => ({ default: m.FriendsPage })));
const MessagesPage = lazy(() => import('@/pages/MessagesPage').then((m) => ({ default: m.MessagesPage })));
const PlayerPage = lazy(() => import('@/pages/PlayerPage').then((m) => ({ default: m.PlayerPage })));
const ProfileEditPage = lazy(() => import('@/pages/ProfileEditPage').then((m) => ({ default: m.ProfileEditPage })));
const ProfilePage = lazy(() => import('@/pages/ProfilePage').then((m) => ({ default: m.ProfilePage })));
const RoomFormPage = lazy(() => import('@/pages/RoomFormPage').then((m) => ({ default: m.RoomFormPage })));
const RoomPage = lazy(() => import('@/pages/RoomPage').then((m) => ({ default: m.RoomPage })));
const ShirtFormPage = lazy(() => import('@/pages/ShirtFormPage').then((m) => ({ default: m.ShirtFormPage })));
const ShirtPage = lazy(() => import('@/pages/ShirtPage').then((m) => ({ default: m.ShirtPage })));

const SponsorPage = lazy(() => import('@/pages/SponsorPage').then((m) => ({ default: m.SponsorPage })));
const SponsorsPage = lazy(() => import('@/pages/SponsorsPage').then((m) => ({ default: m.SponsorsPage })));
const TimelinePage = lazy(() => import('@/pages/TimelinePage').then((m) => ({ default: m.TimelinePage })));
const TeamsPage = lazy(() => import('@/pages/TeamsPage').then((m) => ({ default: m.TeamsPage })));
const TeamPage = lazy(() => import('@/pages/TeamPage').then((m) => ({ default: m.TeamPage })));
const HistoryFormPage = lazy(() => import('@/pages/HistoryFormPage').then((m) => ({ default: m.HistoryFormPage })));
const ReportsPage = lazy(() => import('@/pages/ReportsPage').then((m) => ({ default: m.ReportsPage })));
const ProposalsPage = lazy(() => import('@/pages/ProposalsPage').then((m) => ({ default: m.ProposalsPage })));
const DealsPage = lazy(() => import('@/pages/DealsPage').then((m) => ({ default: m.DealsPage })));
const DealPage = lazy(() => import('@/pages/DealPage').then((m) => ({ default: m.DealPage })));
const DealFormPage = lazy(() => import('@/pages/DealFormPage').then((m) => ({ default: m.DealFormPage })));
const NoticesPage = lazy(() => import('@/pages/NoticesPage').then((m) => ({ default: m.NoticesPage })));
const WishesPage = lazy(() => import('@/pages/WishesPage').then((m) => ({ default: m.WishesPage })));

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      // recusas do servidor (4xx) não mudam ao repetir
      retry: (count, error) => count < 2 && !(error instanceof ApiError && error.status >= 400 && error.status < 500),
    },
  },
});

/** Ver não pede conta. Só o que é da própria pessoa, ou serve para criar e conversar, passa pelo login. */
const PERSONAL = /^\/(entrar|colecao|perfil|historia|denuncias|negociacoes|negociar|avisos|amigos|mensagens)(\/|$)|^\/(camisas|salas)\/(nova$|[^/]+\/editar$)|^\/jogos\/[^/]+\/sumula$|^\/times\/[^/]+\/contar$/;

function Shell() {
  const { user } = useAuth();
  const { pathname } = useLocation();
  if (user)
    return (
      <ViewAsProvider>
        <AppLayout />
      </ViewAsProvider>
    );
  return PERSONAL.test(pathname) ? <AuthPage /> : <GuestLayout />;
}

function Home() {
  return <Navigate to={useAuth().user ? '/colecao' : '/comunidade'} replace />;
}

/** Quem entrou a partir de uma página aberta volta para onde estava indo. */
function AfterLogin() {
  const from = useLocation().state as { from?: string } | null;
  return <Navigate to={from?.from ?? '/colecao'} replace />;
}

const router = createBrowserRouter([
  {
    element: <Shell />,
    errorElement: <Crash />,
    children: [
      { path: '/colecao', element: <CollectionPage /> },
      { path: '/camisas/nova', element: <ShirtFormPage key="new" /> },
      { path: '/camisas/:id', element: <ShirtPage /> },
      { path: '/camisas/:id/editar', element: <ShirtFormPage key="edit" /> },
      { path: '/salas/nova', element: <RoomFormPage key="new" /> },
      { path: '/salas/:id', element: <RoomPage /> },
      { path: '/salas/:id/editar', element: <RoomFormPage key="edit" /> },
      { path: '/jogos/:id', element: <MatchPage /> },
      { path: '/jogos/:id/sumula', element: <MatchSheetPage /> },
      { path: '/jogadores/:slug', element: <PlayerPage /> },
      { path: '/times', element: <TeamsPage /> },
      { path: '/times/:slug', element: <TeamPage /> },
      { path: '/times/:slug/contar', element: <HistoryFormPage /> },
      { path: '/historia', element: <ProposalsPage /> },
      { path: '/denuncias', element: <ReportsPage /> },
      { path: '/comunidade', element: <FeedPage /> },
      { path: '/feed', element: <Navigate to="/comunidade" replace /> },
      { path: '/publicacoes/:id', element: <PostPage /> },
      { path: '/negociacoes', element: <DealsPage /> },
      { path: '/negociacoes/:id', element: <DealPage /> },
      { path: '/negociacoes/:id/contraproposta', element: <DealFormPage key="counter" /> },
      { path: '/negociar/:userId', element: <DealFormPage key="new" /> },
      { path: '/avisos', element: <NoticesPage /> },
      { path: '/amigos', element: <FriendsPage /> },
      { path: '/mensagens', element: <MessagesPage /> },
      { path: '/mensagens/:userId', element: <MessagesPage /> },
      { path: '/perfil', element: <ProfilePage /> },
      { path: '/perfil/editar', element: <ProfileEditPage /> },
      { path: '/pessoas/:id', element: <ProfilePage /> },
      { path: '/pessoas/:id/linha-do-tempo', element: <TimelinePage /> },
      { path: '/pessoas/:id/procuradas', element: <WishesPage /> },
      { path: '/pessoas/:id/patrocinadores', element: <SponsorsPage /> },
      { path: '/pessoas/:id/patrocinadores/:slug', element: <SponsorPage /> },
      { path: '/entrar', element: <AfterLogin /> },
      { path: '*', element: <Home /> },
    ],
  },
]);

function Gate() {
  const { status, retry } = useAuth();
  if (status === 'loading') return <Loading />;
  if (status === 'offline') return <ErrorState error={new ApiError('', 0, 'offline')} onRetry={retry} />;
  return (
    <>
      <RouterProvider router={router} />
      <RecoveryCode />
    </>
  );
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <LocaleProvider>
        <FeedbackProvider>
          <AuthProvider>
            <Gate />
          </AuthProvider>
        </FeedbackProvider>
      </LocaleProvider>
    </QueryClientProvider>
  );
}
