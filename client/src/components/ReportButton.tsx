import { useEffect, useRef, useState, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
import { useMutation } from '@tanstack/react-query';
import styled from 'styled-components';
import { REPORT_REASONS, type ReportKind, type ReportReason } from '@/types';
import * as api from '@/utils/api';
import { useAuth } from '@/contexts/AuthContext';
import { useFeedback } from '@/contexts/FeedbackContext';
import { useT } from '@/contexts/LocaleContext';
import { useViewAs } from '@/contexts/ViewAsContext';
import { Button, Field, IconButton, Modal, Textarea } from '@/components/ui';
import { FlagIcon } from '@/components/icons';

const Dialog = styled(Modal)`
  width: min(440px, calc(100vw - 24px));

  form {
    display: grid;
    gap: 14px;
  }
  fieldset {
    display: grid;
    margin: 0;
    padding: 0;
    border: 0;
  }
  fieldset label {
    display: flex;
    align-items: center;
    gap: 10px;
    min-height: 42px;
  }
  input {
    width: 18px;
    height: 18px;
    accent-color: var(--accent);
  }
  .tools {
    display: flex;
    flex-wrap: wrap;
    justify-content: flex-end;
    gap: 10px;
  }
`;

function ReportDialog({ kind, target, onClose }: { kind: ReportKind; target: string; onClose: () => void }) {
  const { t } = useT();
  const { notify, notifyError } = useFeedback();
  const ref = useRef<HTMLDialogElement>(null);
  const [reason, setReason] = useState<ReportReason | ''>('');
  const [text, setText] = useState('');
  useEffect(() => ref.current?.showModal(), []);
  const send = useMutation({
    mutationFn: () => api.sendReport({ kind, target, reason: reason as ReportReason, text }),
    onSuccess: () => {
      notify(t('report.sent'));
      onClose();
    },
    onError: notifyError,
  });
  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (reason) send.mutate();
  }
  return createPortal(
    <Dialog ref={ref} onClose={onClose} aria-labelledby="report-title">
      <h2 id="report-title">{t(`report.title.${kind}`)}</h2>
      <p>{t('report.help')}</p>
      <form onSubmit={handleSubmit}>
        <fieldset>
          <legend className="sr-only">{t('report.reason')}</legend>
          {REPORT_REASONS.map((r) => (
            <label key={r}>
              <input type="radio" name="reason" value={r} checked={reason === r} onChange={() => setReason(r)} required />
              {t(`report.reason.${r}`)}
            </label>
          ))}
        </fieldset>
        <Field label={t('report.text')}>
          <Textarea value={text} maxLength={1000} rows={3} onChange={(e) => setText(e.target.value)} />
        </Field>
        <div className="tools">
          <Button type="button" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button $variant="danger" disabled={!reason || send.isPending}>
            {t('report.send')}
          </Button>
        </div>
      </form>
    </Dialog>,
    document.body
  );
}

/** Só para o que é de outra pessoa; quem chama decide isso. `icon`: só a bandeira, para lugares apertados. */
export function ReportButton({ kind, target, icon }: { kind: ReportKind; target: string; icon?: boolean }) {
  const { t } = useT();
  const { user } = useAuth();
  const { viewAs } = useViewAs();
  const [open, setOpen] = useState(false);
  if (!user || viewAs) return null;
  return (
    <>
      {icon ? (
        <IconButton type="button" onClick={() => setOpen(true)} aria-label={t(`report.title.${kind}`)} title={t('report.action')}>
          <FlagIcon size={17} />
        </IconButton>
      ) : (
        <Button type="button" $variant="quiet" onClick={() => setOpen(true)}>
          <FlagIcon size={17} />
          {t('report.action')}
        </Button>
      )}
      {open && <ReportDialog kind={kind} target={target} onClose={() => setOpen(false)} />}
    </>
  );
}
