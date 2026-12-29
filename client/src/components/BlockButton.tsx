import type { Person } from '@/types';
import { useFeedback } from '@/contexts/FeedbackContext';
import { useT } from '@/contexts/LocaleContext';
import { useViewAs } from '@/contexts/ViewAsContext';
import { useSetBlock } from '@/hooks/friends';
import { Button } from '@/components/ui';

export function BlockButton({ person, blocked }: { person: Pick<Person, 'id' | 'name'>; blocked: boolean }) {
  const { t } = useT();
  const { confirm } = useFeedback();
  const { viewAs } = useViewAs();
  const set = useSetBlock();
  async function handleClick() {
    if (blocked || (await confirm({ message: t('block.confirm', { name: person.name }), confirmLabel: t('block.action') }))) set.mutate({ id: person.id, block: !blocked });
  }
  if (viewAs) return null;
  return (
    <Button type="button" $variant={blocked ? undefined : 'quiet'} onClick={handleClick} disabled={set.isPending}>
      {t(blocked ? 'block.undo' : 'block.action')}
    </Button>
  );
}
