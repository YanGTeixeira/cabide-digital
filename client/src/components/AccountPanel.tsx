import { useState, type FormEvent } from 'react';
import { useMutation } from '@tanstack/react-query';
import styled from 'styled-components';
import * as api from '@/utils/api';
import { useAuth, useUser } from '@/contexts/AuthContext';
import { useFeedback } from '@/contexts/FeedbackContext';
import { useT } from '@/contexts/LocaleContext';
import { Button, Field, Input, Panel } from '@/components/ui';

const Wrap = styled.div`
  display: grid;
  gap: 20px;
  max-width: 620px;
  margin: 40px auto 0;

  form {
    display: grid;
    gap: 16px;
    justify-items: start;
  }
  label {
    width: 100%;
  }
  p {
    margin-bottom: 16px;
    color: var(--ink-2);
  }
`;

/** Senha e fim da conta, fora do formulário do perfil: salvar um não mexe no outro. */
export function AccountPanel() {
  const { t } = useT();
  const { email, hasRecovery } = useUser();
  const { changePassword, renewRecovery, logout } = useAuth();
  const { notify, notifyError, confirm } = useFeedback();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [leaving, setLeaving] = useState('');
  const [proof, setProof] = useState('');

  const change = useMutation({
    mutationFn: () => changePassword(current, next),
    onSuccess: () => {
      setCurrent('');
      setNext('');
      notify(t('account.passwordChanged'));
    },
    onError: notifyError,
  });
  const renew = useMutation({ mutationFn: () => renewRecovery(proof), onSuccess: () => setProof(''), onError: notifyError });
  const remove = useMutation({
    mutationFn: () => api.deleteAccount(leaving),
    onSuccess: () => {
      notify(t('account.deleted'));
      logout();
    },
    onError: notifyError,
  });

  function submitChange(e: FormEvent) {
    e.preventDefault();
    change.mutate();
  }
  async function submitRemove(e: FormEvent) {
    e.preventDefault();
    if (await confirm({ message: t('account.confirmDelete'), confirmLabel: t('account.delete') })) remove.mutate();
  }

  return (
    <Wrap>
      <Panel>
        <h2>{t('account.password')}</h2>
        <form onSubmit={submitChange}>
          <input type="email" value={email} autoComplete="username" readOnly hidden />
          <Field label={t('account.current')}>
            <Input type="password" value={current} onChange={(e) => setCurrent(e.target.value)} required autoComplete="current-password" />
          </Field>
          <Field label={t('account.new')}>
            <Input type="password" value={next} onChange={(e) => setNext(e.target.value)} required minLength={8} autoComplete="new-password" />
          </Field>
          <Button disabled={change.isPending}>{t('account.change')}</Button>
        </form>
      </Panel>
      <Panel>
        <h2>{t('recovery.panel')}</h2>
        <p>{t(hasRecovery ? 'recovery.has' : 'recovery.hasNot')}</p>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            renew.mutate();
          }}
        >
          <Field label={t('account.current')}>
            <Input type="password" value={proof} onChange={(e) => setProof(e.target.value)} required autoComplete="current-password" />
          </Field>
          <Button $variant={hasRecovery ? undefined : 'solid'} disabled={renew.isPending}>
            {t(hasRecovery ? 'recovery.renew' : 'recovery.create')}
          </Button>
        </form>
      </Panel>
      <Panel>
        <h2>{t('account.delete')}</h2>
        <p>{t('account.deleteHelp')}</p>
        <form onSubmit={submitRemove}>
          <Field label={t('account.current')}>
            <Input type="password" value={leaving} onChange={(e) => setLeaving(e.target.value)} required autoComplete="off" />
          </Field>
          <Button $variant="danger" disabled={remove.isPending}>
            {t('account.delete')}
          </Button>
        </form>
      </Panel>
    </Wrap>
  );
}
