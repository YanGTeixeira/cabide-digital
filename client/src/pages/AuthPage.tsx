import { useState, type FormEvent } from 'react';
import styled from 'styled-components';
import { useAuth } from '@/contexts/AuthContext';
import { useErrorText } from '@/contexts/FeedbackContext';
import { useT } from '@/contexts/LocaleContext';
import { LOCALES } from '@/i18n/translations';
import { Link } from 'react-router-dom';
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

  p {
    margin-top: 14px;
    font-size: var(--text-sm);
  }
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

/** Quem chega por um QR Code ou link de camisa, sala ou pessoa cai nela depois de entrar. */
const LINK = /^\/(camisas|salas|pessoas|jogos|jogadores)\/[^/]+$/;

export function AuthPage() {
  const { login, register, recover } = useAuth();
  const { t, locale, setLocale } = useT();
  const errorText = useErrorText();
  const [mode, setMode] = useState<'login' | 'register' | 'recover'>('login');
  const [form, setForm] = useState({ name: '', email: '', password: '', code: '' });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const set = (patch: Partial<typeof form>) => setForm((f) => ({ ...f, ...patch }));
  const isLogin = mode === 'login';
  const forgot = mode === 'recover';
  function go(next: typeof mode) {
    setMode(next);
    setError('');
    set({ password: '' });
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError('');
    try {
      if (isLogin) await login(form.email, form.password);
      else if (forgot) await recover(form.email, form.code, form.password);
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
        <p>{t(forgot ? 'recovery.useHelp' : LINK.test(location.pathname) ? 'auth.toOpenLink' : 'app.tagline')}</p>
        <form onSubmit={handleSubmit}>
          {mode === 'register' && (
            <Field label={t('auth.name')}>
              <Input value={form.name} onChange={(e) => set({ name: e.target.value })} required maxLength={80} autoComplete="name" />
            </Field>
          )}
          <Field label={t('auth.email')}>
            <Input type="email" value={form.email} onChange={(e) => set({ email: e.target.value })} required autoComplete="email" />
          </Field>
          {forgot && (
            <Field label={t('recovery.code')}>
              <Input value={form.code} onChange={(e) => set({ code: e.target.value })} required maxLength={40} placeholder="XXXX-XXXX-XXXX-XXXX" autoComplete="off" autoCapitalize="characters" spellCheck={false} />
            </Field>
          )}
          <Field label={t(forgot ? 'account.new' : 'auth.password')}>
            <Input
              type="password"
              value={form.password}
              onChange={(e) => set({ password: e.target.value })}
              required
              minLength={isLogin ? undefined : 8}
              autoComplete={isLogin ? 'current-password' : 'new-password'}
            />
          </Field>
          {error && <Error role="alert">{error}</Error>}
          <Button $variant="solid" disabled={submitting}>
            {t(isLogin ? 'auth.login' : forgot ? 'recovery.use' : 'auth.register')}
          </Button>
        </form>
        <Switch>
          {!forgot && t(isLogin ? 'auth.noAccount' : 'auth.hasAccount')}{' '}
          <button onClick={() => go(isLogin ? 'register' : 'login')}>{t(isLogin ? 'auth.register' : forgot ? 'recovery.back' : 'auth.login')}</button>
          {isLogin ? (
            <p>
              <button onClick={() => go('recover')}>{t('recovery.forgot')}</button>
            </p>
          ) : (
            <p>{t(forgot ? 'auth.forgot' : 'auth.notice')}</p>
          )}
        </Switch>
        <Link to="/comunidade">
          <u>{t('guest.browse')}</u>
        </Link>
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
