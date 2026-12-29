import { useEffect } from 'react';
import { useT } from '@/contexts/LocaleContext';

/** Nome da página na aba, no histórico e em quem compartilha o link. */
export function useTitle(name: string | undefined) {
  const { t } = useT();
  const app = t('app.name');
  useEffect(() => {
    document.title = name ? `${name} | ${app}` : app;
    return () => {
      document.title = app;
    };
  }, [name, app]);
}
