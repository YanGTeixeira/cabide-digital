import { useLocation } from 'react-router-dom';
import { useT } from '@/contexts/LocaleContext';
import { ButtonLink, EmptyState } from '@/components/ui';

/** Para quem não entrou: reservado e inexistente têm a mesma resposta, e entrar pode resolver. */
export function Closed() {
  const { t } = useT();
  const { pathname, search } = useLocation();
  return (
    <EmptyState
      action={
        <ButtonLink to="/entrar" state={{ from: pathname + search }} $variant="solid">
          {t('guest.enter')}
        </ButtonLink>
      }
    >
      {t('guest.closed')}
    </EmptyState>
  );
}
