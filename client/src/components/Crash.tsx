import { useEffect } from 'react';
import { useRouteError } from 'react-router-dom';
import { useT } from '@/contexts/LocaleContext';
import { Button, EmptyState } from '@/components/ui';

/** Última defesa: uma tela que quebrou vira um aviso com saída, e não uma página em branco. */
export function Crash() {
  const { t } = useT();
  const error = useRouteError();
  useEffect(() => console.error(error), [error]);
  return (
    <main role="alert">
      <EmptyState action={<Button onClick={() => location.assign('/colecao')}>{t('crash.back')}</Button>}>{t('crash.text')}</EmptyState>
    </main>
  );
}
