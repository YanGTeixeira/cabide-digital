import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createBrowserRouter, Navigate, RouterProvider } from 'react-router-dom';
import { ApiError } from '@/utils/api';
import { AuthProvider, useAuth } from '@/contexts/AuthContext';
import { FeedbackProvider } from '@/contexts/FeedbackContext';
import { LocaleProvider } from '@/contexts/LocaleContext';
import { ViewAsProvider } from '@/contexts/ViewAsContext';
import { AppLayout } from '@/components/AppLayout';
import { ErrorState, Loading } from '@/components/ui';
import { AuthPage } from '@/pages/AuthPage';
import { CollectionPage } from '@/pages/CollectionPage';
import { FeedPage } from '@/pages/FeedPage';
import { FriendsPage } from '@/pages/FriendsPage';
import { MatchPage } from '@/pages/MatchPage';
import { MessagesPage } from '@/pages/MessagesPage';
import { PlayerPage } from '@/pages/PlayerPage';
import { ProfileEditPage } from '@/pages/ProfileEditPage';
import { ProfilePage } from '@/pages/ProfilePage';
import { RoomFormPage } from '@/pages/RoomFormPage';
import { RoomPage } from '@/pages/RoomPage';
import { ShirtFormPage } from '@/pages/ShirtFormPage';
import { ShirtPage } from '@/pages/ShirtPage';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      // recusas do servidor (4xx) não mudam ao repetir
      retry: (count, error) => count < 2 && !(error instanceof ApiError && error.status >= 400 && error.status < 500),
    },
  },
});

const router = createBrowserRouter([
  {
    element: <AppLayout />,
    children: [
      { path: '/colecao', element: <CollectionPage /> },
      { path: '/camisas/nova', element: <ShirtFormPage key="new" /> },
      { path: '/camisas/:id', element: <ShirtPage /> },
      { path: '/camisas/:id/editar', element: <ShirtFormPage key="edit" /> },
      { path: '/salas/nova', element: <RoomFormPage key="new" /> },
      { path: '/salas/:id', element: <RoomPage /> },
      { path: '/salas/:id/editar', element: <RoomFormPage key="edit" /> },
      { path: '/jogos/:id', element: <MatchPage /> },
      { path: '/jogadores/:slug', element: <PlayerPage /> },
      { path: '/feed', element: <FeedPage /> },
      { path: '/amigos', element: <FriendsPage /> },
      { path: '/mensagens', element: <MessagesPage /> },
      { path: '/mensagens/:userId', element: <MessagesPage /> },
      { path: '/perfil', element: <ProfilePage /> },
      { path: '/perfil/editar', element: <ProfileEditPage /> },
      { path: '/pessoas/:id', element: <ProfilePage /> },
      { path: '*', element: <Navigate to="/colecao" replace /> },
    ],
  },
]);

function Gate() {
  const { user, status, retry } = useAuth();
  if (status === 'loading') return <Loading />;
  if (status === 'offline') return <ErrorState error={new ApiError('', 0, 'offline')} onRetry={retry} />;
  if (!user) return <AuthPage />;
  return (
    <ViewAsProvider>
      <RouterProvider router={router} />
    </ViewAsProvider>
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
