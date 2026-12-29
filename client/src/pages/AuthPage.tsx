import { useState, type FormEvent } from 'react';
import styled from 'styled-components';
import { useAuth } from '@/contexts/AuthContext';
import { useErrorText } from '@/contexts/FeedbackContext';
import { useT } from '@/contexts/LocaleContext';
import { LOCALES } from '@/i18n/translations';
import { Button, Field, FilterBar, FilterButton, Input } from '@/components/ui';
import { HangerIcon } from '@/components/icons';

const Wrap = styled.div`
  display: grid;
  align-content: center;
  justify-content: center;
  min-height: 100dvh;
  padding: 32px 20px;
`;
const Card = styled.main`
  width: min(400px, calc(100vw - 40px));

  > svg {
    margin-bottom: 14px;
    color: var(--accent-text);
  }
  > p {
    margin: 10px 0 28px;
    color: var(--ink-2);
  }
  form {
    display: grid;
    gap: 16px;
  }
`;
const Error = styled.p`
  color: var(--danger);
  font-weight: 600;
`;
const Switch = styled.div`
  margin: 22px 0 32px;
  color: var(--ink-2);

  button {
    padding: 0;
    border: 0;
    background: none;
    color: var(--accent-text);
    font-weight: 650;
    text-decoration: underline;
    text-underline-offset: 3px;
  }
`;

export function AuthPage() {
  const { login, register } = useAuth();
  const { t, locale, setLocale } = useT();
  const errorText = useErrorText();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const set = (patch: Partial<typeof form>) => setForm((f) => ({ ...f, ...patch }));
  const isLogin = mode === 'login';

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError('');
    try {
      if (isLogin) await login(form.email, form.password);
      else await register(form.name, form.email, form.password);
    } catch (err) {
      setError(errorText(err));
      setSubmitting(false);
    }
  }

  return (
    <Wrap>
      <Card>
        <HangerIcon size={52} />
        <h1>{t('app.name')}</h1>
        <p>{t('app.tagline')}</p>
        <form onSubmit={handleSubmit}>
          {!isLogin && (
            <Field label={t('auth.name')}>
              <Input value={form.name} onChange={(e) => set({ name: e.target.value })} required maxLength={80} autoComplete="name" />
            </Field>
          )}
          <Field label={t('auth.email')}>
            <Input type="email" value={form.email} onChange={(e) => set({ email: e.target.value })} required autoComplete="email" />
          </Field>
          <Field label={t('auth.password')}>
            <Input
              type="password"
              value={form.password}
              onChange={(e) => set({ password: e.target.value })}
              required
              minLength={isLogin ? undefined : 6}
              autoComplete={isLogin ? 'current-password' : 'new-password'}
            />
          </Field>
          {error && <Error role="alert">{error}</Error>}
          <Button $variant="solid" disabled={submitting}>
            {t(isLogin ? 'auth.login' : 'auth.register')}
          </Button>
        </form>
        <Switch>
          {t(isLogin ? 'auth.noAccount' : 'auth.hasAccount')}{' '}
          <button
            onClick={() => {
              setMode(isLogin ? 'register' : 'login');
              setError('');
            }}
          >
            {t(isLogin ? 'auth.register' : 'auth.login')}
          </button>
        </Switch>
        <FilterBar role="group" aria-label={t('nav.language')}>
          {LOCALES.map((l) => (
            <FilterButton key={l.code} aria-pressed={locale === l.code} onClick={() => setLocale(l.code)}>
              {l.label}
            </FilterButton>
          ))}
        </FilterBar>
      </Card>
    </Wrap>
  );
}
