import { useEffect, useState } from 'react';
import styled from 'styled-components';
import type { NewShirtInput, Shirt, SortMode, StatusFilter, ViewName } from '@/types';
import * as api from '@/utils/api';
import { compressImage } from '@/utils/image';
import { AuthProvider, useAuth } from '@/contexts/AuthContext';
import { LocaleProvider, useT } from '@/contexts/LocaleContext';
import { AuthScreen } from '@/components/AuthScreen';
import { Nav } from '@/components/Nav';
import { CollectionView } from '@/components/CollectionView';
import { FeedView } from '@/components/FeedView';
import { MessagesView } from '@/components/MessagesView';
import { PublicProfileModal } from '@/components/PublicProfileModal';
import { ProfileView } from '@/components/ProfileView';
import { ShirtFormModal } from '@/components/ShirtFormModal';
import { ShirtDetailModal } from '@/components/ShirtDetailModal';
import { ProfileEditModal } from '@/components/ProfileEditModal';

const Shell = styled.div`
  max-width: 1180px;
  margin: 0 auto;
  min-height: 100vh;
  padding: 0 24px;

  @media (max-width: 720px) {
    padding: 0 16px;
  }
`;

const Main = styled.main`
  padding: 26px 0 60px;

  @media (max-width: 720px) {
    padding-bottom: 88px;
  }
`;

const CenteredMsg = styled.div`
  min-height: 100vh;
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--text-tertiary);
  font-size: 13px;
`;

function AppShell() {
  const { user, logout, updateUser } = useAuth();
  const [shirts, setShirts] = useState<Shirt[]>([]);
  const [view, setView] = useState<ViewName>('collection');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('todas');
  const [sort, setSort] = useState<SortMode>('recent');

  const [formOpen, setFormOpen] = useState(false);
  const [editingShirt, setEditingShirt] = useState<Shirt | null>(null);
  const [detailShirt, setDetailShirt] = useState<Shirt | null>(null);
  const [viewingUserId, setViewingUserId] = useState<string | null>(null);
  const [profileEditOpen, setProfileEditOpen] = useState(false);
  const [messageTargetUserId, setMessageTargetUserId] = useState<string | null>(null);
  const [unreadMessages, setUnreadMessages] = useState(0);

  useEffect(() => {
    api
      .fetchShirts()
      .then((res) => setShirts(res.shirts))
      .catch((e) => console.error('Falha ao carregar camisas', e));
  }, []);

  // contador de mensagens não lidas (bolinha na aba) — atualiza ao trocar de aba e a cada 15s
  useEffect(() => {
    function refresh() {
      api
        .fetchConversations()
        .then((res) => setUnreadMessages(res.conversations.reduce((sum, c) => sum + c.unreadCount, 0)))
        .catch(() => {
          // falha silenciosa — é só um indicador visual
        });
    }
    refresh();
    const interval = setInterval(refresh, 15000);
    return () => clearInterval(interval);
  }, [view]);

  async function handleSaveShirt(input: NewShirtInput) {
    try {
      if (editingShirt) {
        const res = await api.updateShirt(editingShirt.id, input);
        setShirts((prev) => prev.map((s) => (s.id === res.shirt.id ? res.shirt : s)));
      } else {
        const res = await api.createShirt(input);
        setShirts((prev) => [res.shirt, ...prev]);
      }
    } catch (e) {
      alert(e instanceof Error ? e.message : 'Não foi possível salvar a camisa.');
    }
  }

  async function handleToggleFavorite(id: string) {
    try {
      const res = await api.toggleFavorite(id);
      setShirts((prev) => prev.map((s) => (s.id === id ? res.shirt : s)));
    } catch (e) {
      console.error('Falha ao favoritar', e);
    }
  }

  async function handleDeleteShirt(id: string) {
    try {
      await api.deleteShirt(id);
      setShirts((prev) => prev.filter((s) => s.id !== id));
    } catch (e) {
      alert(e instanceof Error ? e.message : 'Não foi possível excluir.');
    }
  }

  async function handleSaveProfile(patch: Parameters<typeof api.updateProfile>[0]) {
    try {
      const res = await api.updateProfile(patch);
      updateUser(res.user);
    } catch (e) {
      alert(e instanceof Error ? e.message : 'Não foi possível salvar o perfil.');
    }
  }

  async function handleAvatarChange(file: File) {
    const compressed = await compressImage(file, 400);
    await handleSaveProfile({ avatar: compressed.dataUrl });
  }

  function handleOpenProfile(ownerId: string) {
    if (ownerId === user?.id) {
      setView('profile');
    } else {
      setViewingUserId(ownerId);
    }
  }

  function handleStartMessage(userId: string) {
    setViewingUserId(null);
    setMessageTargetUserId(userId);
    setView('messages');
  }

  if (!user) return null; // AppContent só monta AppShell quando há usuário

  const detailShirtLive = detailShirt ? shirts.find((s) => s.id === detailShirt.id) ?? null : null;

  return (
    <>
      <Shell>
        <Nav
          active={view}
          onChange={setView}
          search={search}
          onSearchChange={setSearch}
          onAdd={() => {
            setEditingShirt(null);
            setFormOpen(true);
          }}
          onLogout={logout}
          unreadMessages={unreadMessages}
        />

        <Main>
          {view === 'collection' && (
            <CollectionView
              shirts={shirts}
              search={search}
              statusFilter={statusFilter}
              onStatusFilterChange={setStatusFilter}
              sort={sort}
              onSortChange={setSort}
              onOpenShirt={(id) => setDetailShirt(shirts.find((s) => s.id === id) ?? null)}
              onToggleFavorite={handleToggleFavorite}
            />
          )}
          {view === 'feed' && <FeedView onOpenProfile={handleOpenProfile} />}
          {view === 'messages' && (
            <MessagesView initialUserId={messageTargetUserId} onConsumedInitial={() => setMessageTargetUserId(null)} />
          )}
          {view === 'profile' && (
            <ProfileView
              user={user}
              shirts={shirts}
              onEditProfile={() => setProfileEditOpen(true)}
              onEditAvatar={handleAvatarChange}
              onOpenShirt={(id) => setDetailShirt(shirts.find((s) => s.id === id) ?? null)}
            />
          )}
        </Main>
      </Shell>

      <ShirtFormModal open={formOpen} editing={editingShirt} onClose={() => setFormOpen(false)} onSave={handleSaveShirt} />

      <ShirtDetailModal
        open={!!detailShirtLive}
        shirt={detailShirtLive}
        onClose={() => setDetailShirt(null)}
        onEdit={(s) => {
          setDetailShirt(null);
          setEditingShirt(s);
          setFormOpen(true);
        }}
        onDelete={handleDeleteShirt}
      />

      <ProfileEditModal open={profileEditOpen} user={user} onClose={() => setProfileEditOpen(false)} onSave={handleSaveProfile} />

      <PublicProfileModal userId={viewingUserId} onClose={() => setViewingUserId(null)} onStartMessage={handleStartMessage} />
    </>
  );
}

function AppContent() {
  const { user, loading } = useAuth();
  const { t } = useT();
  if (loading) return <CenteredMsg>{t('common.loading')}</CenteredMsg>;
  if (!user) return <AuthScreen />;
  return <AppShell />;
}

export default function App() {
  return (
    <LocaleProvider>
      <AuthProvider>
        <AppContent />
      </AuthProvider>
    </LocaleProvider>
  );
}
