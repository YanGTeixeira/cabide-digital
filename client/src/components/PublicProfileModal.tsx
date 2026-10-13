import { useEffect, useState } from 'react';
import styled from 'styled-components';
import type { PublicUser, Shirt } from '@/types';
import * as api from '@/utils/api';
import { Overlay, ModalBox, CloseX } from '@/components/ui';
import { CloseIcon, ChatIcon } from '@/components/icons';
import { OutlineButton } from '@/components/ui';
import { ProfileView } from '@/components/ProfileView';
import { ShirtDetailModal } from '@/components/ShirtDetailModal';
import { useT } from '@/contexts/LocaleContext';

const Wide = styled(ModalBox)`
  max-width: 980px;
`;

const CenteredMsg = styled.div`
  padding: 60px 20px;
  text-align: center;
  color: var(--text-tertiary);
  font-size: 13px;
`;

const MessageBar = styled.div`
  display: flex;
  justify-content: flex-end;
  padding-right: 34px;
  margin-bottom: 12px;
`;

interface PublicProfileModalProps {
  userId: string | null;
  onClose: () => void;
  onStartMessage: (userId: string) => void;
}

export function PublicProfileModal({ userId, onClose, onStartMessage }: PublicProfileModalProps) {
  const { t } = useT();
  const [user, setUser] = useState<PublicUser | null>(null);
  const [shirts, setShirts] = useState<Shirt[]>([]);
  const [loading, setLoading] = useState(false);
  const [viewingShirt, setViewingShirt] = useState<Shirt | null>(null);

  useEffect(() => {
    if (!userId) return;
    setLoading(true);
    setUser(null);
    setShirts([]);
    Promise.all([api.fetchPublicUser(userId), api.fetchPublicShirts(userId)])
      .then(([userRes, shirtsRes]) => {
        setUser(userRes.user);
        setShirts(shirtsRes.shirts);
      })
      .catch((e) => console.error('Falha ao carregar perfil público', e))
      .finally(() => setLoading(false));
  }, [userId]);

  return (
    <>
      <Overlay $open={!!userId}>
        <Wide>
          <CloseX onClick={onClose}>
            <CloseIcon size={16} />
          </CloseX>
          {loading && <CenteredMsg>{t('common.loading')}</CenteredMsg>}
          {!loading && user && userId && (
            <MessageBar>
              <OutlineButton onClick={() => onStartMessage(userId)}>
                <ChatIcon size={14} />
                {t('messages.sendMessage')}
              </OutlineButton>
            </MessageBar>
          )}
          {!loading && user && (
            <ProfileView user={user} shirts={shirts} isOwn={false} onOpenShirt={(id) => setViewingShirt(shirts.find((s) => s.id === id) ?? null)} />
          )}
        </Wide>
      </Overlay>

      <ShirtDetailModal open={!!viewingShirt} shirt={viewingShirt} onClose={() => setViewingShirt(null)} isOwner={false} />
    </>
  );
}
