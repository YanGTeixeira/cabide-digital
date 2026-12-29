import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import styled, { css } from 'styled-components';
import { mediaUrl } from '@/utils/api';
import { avatarColor, initials } from '@/utils/format';
import { useErrorText } from '@/contexts/FeedbackContext';
import { useT } from '@/contexts/LocaleContext';

interface ButtonProps {
  $variant?: 'solid' | 'danger' | 'quiet';
}
const buttonStyle = css<ButtonProps>`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  min-height: 42px;
  padding: 0 18px;
  border: 1px solid var(--steel);
  border-radius: var(--radius);
  background: transparent;
  color: var(--ink);
  font-weight: 600;
  white-space: nowrap;

  &:hover:not(:disabled) {
    background: var(--surface-2);
  }
  ${({ $variant }) =>
    $variant === 'solid' &&
    css`
      background: var(--accent);
      border-color: var(--accent);
      color: var(--on-accent);
      &:hover:not(:disabled) {
        background: var(--accent-hover);
      }
    `}
  ${({ $variant }) =>
    $variant === 'danger' &&
    css`
      border-color: var(--danger);
      color: var(--danger);
    `}
  ${({ $variant }) =>
    $variant === 'quiet' &&
    css`
      border-color: transparent;
      color: var(--ink-2);
      padding: 0 12px;
    `}
`;
export const Button = styled.button<ButtonProps>`
  ${buttonStyle}
`;
/** Navegação com aparência de botão. */
export const ButtonLink = styled(Link)<ButtonProps>`
  ${buttonStyle}
`;

export const IconButton = styled.button`
  display: inline-grid;
  place-items: center;
  width: 42px;
  height: 42px;
  border: 0;
  border-radius: 50%;
  background: none;
  color: var(--ink-2);

  &:hover {
    background: var(--surface-2);
    color: var(--ink);
  }
`;

/** Filtros de escolha única. */
export const FilterBar = styled.div`
  display: flex;
  gap: 4px;
  overflow-x: auto;
  scrollbar-width: none;
  /* espaço pro contorno de foco não ser cortado */
  padding: 3px;
  margin: -3px;
`;
export const FilterButton = styled.button`
  flex-shrink: 0;
  min-height: 38px;
  padding: 0 14px;
  border: 0;
  border-radius: 19px;
  background: none;
  color: var(--ink-2);
  font-weight: 600;

  &:hover {
    background: var(--surface-2);
  }
  &[aria-pressed='true'] {
    background: var(--ink);
    color: var(--bg);
  }
`;

const inputStyle = css`
  width: 100%;
  min-height: 44px;
  padding: 10px 12px;
  border: 1px solid var(--steel);
  border-radius: var(--radius);
  background: var(--surface);
  /* menos de 16px faz o iOS dar zoom ao focar */
  font-size: 1rem;

  &::placeholder {
    color: var(--ink-3);
  }
`;
export const Input = styled.input`
  ${inputStyle}
`;
export const Select = styled.select`
  ${inputStyle}
`;
export const Textarea = styled.textarea`
  ${inputStyle}
  min-height: 110px;
  resize: vertical;
`;

const FieldLabel = styled.label`
  display: grid;
  gap: 6px;
  align-content: start;
  font-weight: 600;

  > input,
  > select,
  > textarea {
    font-weight: 400;
  }
`;
export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <FieldLabel>
      <span>{label}</span>
      {children}
    </FieldLabel>
  );
}

const AvatarBox = styled.span<{ $size: number }>`
  display: inline-grid;
  place-items: center;
  flex-shrink: 0;
  width: ${({ $size }) => $size}px;
  height: ${({ $size }) => $size}px;
  border-radius: 50%;
  overflow: hidden;
  color: #fff;
  font-size: ${({ $size }) => Math.round($size * 0.36)}px;
  font-weight: 700;

  img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }
`;
export function Avatar({ person, size = 40 }: { person: { id: string; name: string; avatar: string | null }; size?: number }) {
  return (
    <AvatarBox $size={size} style={{ background: avatarColor(person.id) }} aria-hidden>
      {person.avatar ? <img src={mediaUrl(person.avatar)} alt="" /> : initials(person.name)}
    </AvatarBox>
  );
}

const Notice = styled.div`
  display: grid;
  justify-items: center;
  gap: 18px;
  max-width: 44ch;
  margin: 0 auto;
  padding: 72px 16px;
  text-align: center;
  color: var(--ink-2);
`;
export function EmptyState({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <Notice>
      <p>{children}</p>
      {action}
    </Notice>
  );
}
export function Loading() {
  const { t } = useT();
  return <Notice role="status">{t('common.loading')}</Notice>;
}
export function ErrorState({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  const { t } = useT();
  const errorText = useErrorText();
  return (
    <Notice role="alert">
      <p>{errorText(error)}</p>
      <Button onClick={onRetry}>{t('common.retry')}</Button>
    </Notice>
  );
}

export const PageHeader = styled.header`
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 4px 16px;
  margin-bottom: 20px;

  p {
    color: var(--ink-2);
  }
`;

export const Panel = styled.section`
  padding: 20px;
  border-radius: var(--radius-lg);
  background: var(--surface);

  > h2 {
    margin-bottom: 16px;
  }
`;

/** Janela por cima da página; abre com `showModal()`. */
export const Modal = styled.dialog`
  max-height: calc(100dvh - 24px);
  padding: 20px;
  border: 0;
  border-radius: var(--radius-lg);
  background: var(--surface);
  color: var(--ink);
  box-shadow: var(--shadow);

  &::backdrop {
    background: rgba(9, 15, 20, 0.55);
  }
  h2 {
    font-size: var(--text-lg);
  }
  > p {
    margin: 6px 0 14px;
    color: var(--ink-2);
  }
`;
