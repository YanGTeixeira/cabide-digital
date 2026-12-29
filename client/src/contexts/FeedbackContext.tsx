import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import styled, { keyframes } from 'styled-components';
import { ApiError } from '@/utils/api';
import { TRANSLATIONS, type TKey } from '@/i18n/translations';
import { useT } from '@/contexts/LocaleContext';
import { Button } from '@/components/ui';

interface ConfirmOptions {
  message: string;
  confirmLabel: string;
}
interface FeedbackValue {
  notify: (message: string) => void;
  notifyError: (error: unknown) => void;
  /** Resolve `true` se a pessoa confirmar. */
  confirm: (options: ConfirmOptions) => Promise<boolean>;
}

const FeedbackContext = createContext<FeedbackValue | null>(null);

/** Mensagem de erro no idioma atual; cai no texto do servidor quando não há tradução. */
export function useErrorText() {
  const { t } = useT();
  return useCallback(
    (error: unknown) => {
      if (!(error instanceof ApiError)) return t('error.internal');
      const key = `error.${error.code}`;
      return key in TRANSLATIONS['pt-BR'] ? t(key as TKey) : error.message;
    },
    [t]
  );
}

const rise = keyframes`from { opacity: 0; transform: translateY(8px); }`;

const ToastArea = styled.div`
  position: fixed;
  left: 0;
  right: 0;
  bottom: calc(var(--nav-height) + 20px + env(safe-area-inset-bottom));
  display: grid;
  justify-items: center;
  gap: 8px;
  padding: 0 16px;
  pointer-events: none;
  z-index: 100;
`;
const Toast = styled.div<{ $error: boolean }>`
  max-width: 460px;
  padding: 11px 16px;
  border-radius: var(--radius);
  background: ${({ $error }) => ($error ? '#8f1d14' : '#15212a')};
  color: #fff;
  box-shadow: var(--shadow);
  animation: ${rise} 0.18s ease-out;
`;
const Dialog = styled.dialog`
  width: min(420px, calc(100vw - 32px));
  padding: 24px;
  border: 0;
  border-radius: var(--radius-lg);
  background: var(--surface);
  color: var(--ink);
  box-shadow: var(--shadow);

  &::backdrop {
    background: rgba(9, 15, 20, 0.55);
  }
  div {
    display: flex;
    flex-wrap: wrap;
    justify-content: flex-end;
    gap: 10px;
    margin-top: 22px;
  }
`;

export function FeedbackProvider({ children }: { children: ReactNode }) {
  const { t } = useT();
  const errorText = useErrorText();
  const [toasts, setToasts] = useState<{ id: number; message: string; error: boolean }[]>([]);
  const [question, setQuestion] = useState<(ConfirmOptions & { resolve: (ok: boolean) => void }) | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const nextId = useRef(0);

  const show = useCallback((message: string, error: boolean) => {
    const id = nextId.current++;
    setToasts((list) => [...list.filter((x) => x.message !== message), { id, message, error }]);
    setTimeout(() => setToasts((list) => list.filter((x) => x.id !== id)), error ? 6000 : 3000);
  }, []);

  useEffect(() => {
    if (question) dialogRef.current?.showModal();
  }, [question]);

  const value = useMemo<FeedbackValue>(
    () => ({
      notify: (message) => show(message, false),
      notifyError: (error) => show(errorText(error), true),
      confirm: (options) => new Promise((resolve) => setQuestion({ ...options, resolve })),
    }),
    [show, errorText]
  );

  function answer(ok: boolean) {
    question?.resolve(ok);
    setQuestion(null);
  }

  return (
    <FeedbackContext.Provider value={value}>
      {children}
      <ToastArea role="status" aria-live="polite">
        {toasts.map((x) => (
          <Toast key={x.id} $error={x.error}>
            {x.message}
          </Toast>
        ))}
      </ToastArea>
      {question && (
        <Dialog ref={dialogRef} onCancel={() => answer(false)} aria-labelledby="confirm-message">
          <p id="confirm-message">{question.message}</p>
          <div>
            <Button type="button" onClick={() => answer(false)}>
              {t('common.cancel')}
            </Button>
            <Button type="button" $variant="danger" onClick={() => answer(true)}>
              {question.confirmLabel}
            </Button>
          </div>
        </Dialog>
      )}
    </FeedbackContext.Provider>
  );
}

export function useFeedback(): FeedbackValue {
  const ctx = useContext(FeedbackContext);
  if (!ctx) throw new Error('useFeedback precisa estar dentro de <FeedbackProvider>');
  return ctx;
}
