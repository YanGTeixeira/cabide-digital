import { useEffect, useRef } from 'react';
import styled from 'styled-components';
import { useAuth } from '@/contexts/AuthContext';
import { useFeedback } from '@/contexts/FeedbackContext';
import { useT } from '@/contexts/LocaleContext';
import { Button, Modal } from '@/components/ui';

const Dialog = styled(Modal)`
  width: min(440px, calc(100vw - 24px));

  output {
    display: block;
    margin: 4px 0 18px;
    padding: 16px 8px;
    border-radius: var(--radius);
    background: var(--surface-2);
    font-size: clamp(1.05rem, 5vw, 1.35rem);
    font-weight: 700;
    font-variant-numeric: tabular-nums;
    letter-spacing: 0.04em;
    text-align: center;
    white-space: nowrap;
    user-select: all;
  }
  div {
    display: flex;
    flex-wrap: wrap;
    justify-content: flex-end;
    gap: 10px;
  }
`;

/** O código aparece uma vez: o servidor só guarda o resumo dele. Esc não fecha, para ninguém perder sem querer. */
export function RecoveryCode() {
  const { t } = useT();
  const { recoveryCode, forgetRecoveryCode } = useAuth();
  const { notify } = useFeedback();
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (recoveryCode && !ref.current?.open) ref.current?.showModal();
  }, [recoveryCode]);
  if (!recoveryCode) return null;
  const copy = () =>
    navigator.clipboard?.writeText(recoveryCode).then(
      () => notify(t('recovery.copied')),
      () => {} // sem permissão: o código continua na tela, selecionável
    );
  return (
    <Dialog ref={ref} onCancel={(e) => e.preventDefault()} onClose={forgetRecoveryCode} aria-labelledby="recovery-title">
      <h2 id="recovery-title">{t('recovery.title')}</h2>
      <p>{t('recovery.help')}</p>
      <output>{recoveryCode}</output>
      <div>
        <Button type="button" onClick={copy}>
          {t('recovery.copy')}
        </Button>
        <Button type="button" $variant="solid" onClick={forgetRecoveryCode}>
          {t('recovery.saved')}
        </Button>
      </div>
    </Dialog>
  );
}
