import { useState, type FormEvent } from 'react';
import styled from 'styled-components';
import { useAuth } from '@/contexts/AuthContext';
import { ShirtIcon } from '@/components/icons';
import { useT } from '@/contexts/LocaleContext';

const Wrap = styled.div`
  min-height: 100vh;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px;
`;

const Card = styled.div`
  width: 100%;
  max-width: 380px;
  background: var(--surface-1);
  border: 1px solid var(--border-hairline);
  border-radius: var(--radius-xl);
  padding: 32px 28px;
`;

const Brand = styled.div`
  display: flex;
  align-items: center;
  gap: 9px;
  font-weight: 800;
  font-size: 15px;
  justify-content: center;
  margin-bottom: 6px;
  color: var(--text-primary);

  svg {
    color: var(--accent);
  }
`;

const Subtitle = styled.p`
  text-align: center;
  font-size: 13px;
  color: var(--text-tertiary);
  margin: 0 0 26px;
`;

const Field = styled.div`
  margin-top: 14px;

  label {
    display: block;
    font-size: 11px;
    text-transform: uppercase;
    letter-spacing: 0.6px;
    color: var(--text-tertiary);
    margin-bottom: 6px;
    font-weight: 700;
  }

  input {
    width: 100%;
    padding: 10px 12px;
    border: 1px solid var(--border-hairline);
    border-radius: 9px;
    font-size: 14px;
    background: var(--surface-2);
    color: var(--text-primary);
    outline: none;

    &:focus {
      border-color: var(--accent);
    }
  }
`;

const SubmitButton = styled.button`
  width: 100%;
  margin-top: 22px;
  padding: 11px;
  border-radius: 9px;
  border: none;
  background: var(--accent);
  color: var(--text-on-accent);
  font-weight: 700;
  font-size: 13.5px;
  cursor: pointer;

  &:hover {
    filter: brightness(1.08);
  }
  &:disabled {
    opacity: 0.6;
    cursor: default;
  }
`;

const SwitchRow = styled.div`
  text-align: center;
  margin-top: 18px;
  font-size: 12.5px;
  color: var(--text-secondary);

  button {
    background: none;
    border: none;
    color: var(--accent);
    font-weight: 600;
    cursor: pointer;
    padding: 0;
    font-size: inherit;
  }
`;

const ErrorMsg = styled.div`
  margin-top: 16px;
  font-size: 12.5px;
  color: var(--danger);
  text-align: center;
`;

const Hint = styled.div`
  margin-top: 18px;
  font-size: 11px;
  color: var(--text-tertiary);
  text-align: center;
  line-height: 1.6;
`;

export function AuthScreen() {
  const { login, register, error } = useAuth();
  const { t } = useT();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      if (mode === 'login') await login(email, password);
      else await register(name, email, password);
    } catch {
      // erro já fica disponível em `error`
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Wrap>
      <Card>
        <Brand>
          <ShirtIcon size={22} />
          {t('app.name')}
        </Brand>
        <Subtitle>{mode === 'login' ? t('auth.loginSubtitle') : t('auth.registerSubtitle')}</Subtitle>

        <form onSubmit={handleSubmit}>
          {mode === 'register' && (
            <Field>
              <label>{t('auth.name')}</label>
              <input type="text" value={name} onChange={(e) => setName(e.target.value)} required />
            </Field>
          )}
          <Field>
            <label>{t('auth.email')}</label>
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
          </Field>
          <Field>
            <label>{t('auth.password')}</label>
            <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={6} />
          </Field>

          <SubmitButton type="submit" disabled={submitting}>
            {submitting ? t('auth.submitLoading') : mode === 'login' ? t('auth.login') : t('auth.register')}
          </SubmitButton>
        </form>

        {error && <ErrorMsg>{error}</ErrorMsg>}

        <SwitchRow>
          {mode === 'login' ? (
            <>
              {t('auth.noAccount')} <button onClick={() => setMode('register')}>{t('auth.register')}</button>
            </>
          ) : (
            <>
              {t('auth.hasAccount')} <button onClick={() => setMode('login')}>{t('auth.login')}</button>
            </>
          )}
        </SwitchRow>

        <Hint>{t('auth.hint')}</Hint>
      </Card>
    </Wrap>
  );
}
