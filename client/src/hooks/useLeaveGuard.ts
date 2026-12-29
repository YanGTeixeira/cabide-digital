import { useEffect } from 'react';
import { useBlocker } from 'react-router-dom';
import { useFeedback } from '@/contexts/FeedbackContext';
import { useT } from '@/contexts/LocaleContext';

/** Rascunho não salvo: avisa ao trocar de tela e ao fechar a aba. `leaving` libera a saída depois de salvar. */
export function useLeaveGuard(dirty: boolean, leaving: { current: boolean }) {
  const { t } = useT();
  const { confirm } = useFeedback();
  const blocker = useBlocker(({ currentLocation, nextLocation }) => dirty && !leaving.current && currentLocation.pathname + currentLocation.search !== nextLocation.pathname + nextLocation.search);
  useEffect(() => {
    if (blocker.state !== 'blocked') return;
    confirm({ message: t('shirtForm.leave'), confirmLabel: t('shirtForm.leaveConfirm') }).then((ok) => (ok ? blocker.proceed() : blocker.reset()));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [blocker.state]);
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);
}
