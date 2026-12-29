import { useLocation } from 'react-router-dom';
import type { Person, Relationship } from '@/types';
import { useAuth } from '@/contexts/AuthContext';
import { useFeedback } from '@/contexts/FeedbackContext';
import { useT } from '@/contexts/LocaleContext';
import { useSetFriend } from '@/hooks/friends';
import { Button, ButtonLink } from '@/components/ui';

export function FriendActions({ person, relationship }: { person: Pick<Person, 'id' | 'name'>; relationship: Relationship }) {
  const { t } = useT();
  const { confirm } = useFeedback();
  const { user } = useAuth();
  const { pathname, search } = useLocation();
  const set = useSetFriend();
  const change = (friend: boolean) => set.mutate({ id: person.id, friend });

  async function handleRemove() {
    if (await confirm({ message: t('friends.confirmRemove', { name: person.name }), confirmLabel: t('friends.remove') })) change(false);
  }

  if (relationship === 'self') return null;
  if (!user)
    return (
      <ButtonLink to="/entrar" state={{ from: pathname + search }}>
        {t('friends.add')}
      </ButtonLink>
    );
  if (relationship === 'friends') {
    return (
      <Button onClick={handleRemove} disabled={set.isPending}>
        {t('friends.remove')}
      </Button>
    );
  }
  if (relationship === 'outgoing') {
    return (
      <Button onClick={() => change(false)} disabled={set.isPending}>
        {t('friends.cancel')}
      </Button>
    );
  }
  return (
    <>
      <Button $variant="solid" onClick={() => change(true)} disabled={set.isPending}>
        {t(relationship === 'incoming' ? 'friends.accept' : 'friends.add')}
      </Button>
      {relationship === 'incoming' && (
        <Button onClick={() => change(false)} disabled={set.isPending}>
          {t('friends.decline')}
        </Button>
      )}
    </>
  );
}
