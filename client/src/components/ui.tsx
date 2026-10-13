import styled from 'styled-components';

export const Overlay = styled.div<{ $open: boolean }>`
  position: fixed;
  inset: 0;
  background: rgba(4, 5, 8, 0.75);
  backdrop-filter: blur(6px);
  display: ${({ $open }) => ($open ? 'flex' : 'none')};
  align-items: flex-start;
  justify-content: center;
  padding: 30px 14px;
  overflow-y: auto;
  z-index: 80;
`;

export const ModalBox = styled.div<{ $wide?: boolean }>`
  background: var(--surface-1);
  border: 1px solid var(--border-hairline);
  color: var(--text-primary);
  border-radius: 18px;
  max-width: ${({ $wide }) => ($wide ? '840px' : '520px')};
  width: 100%;
  box-shadow: 0 30px 70px rgba(0, 0, 0, 0.6);
  padding: 26px 24px 22px;
  position: relative;

  h2 {
    font-weight: 800;
    font-size: 19px;
    letter-spacing: -0.3px;
    margin: 0 0 4px;
  }
`;

export const CloseX = styled.button`
  position: absolute;
  top: 16px;
  right: 18px;
  cursor: pointer;
  color: var(--text-tertiary);
  background: none;
  border: none;
  display: flex;

  &:hover {
    color: var(--text-primary);
  }
`;

export const Field = styled.div`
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

  input[type='text'],
  input[type='number'],
  textarea,
  select {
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

  textarea {
    resize: vertical;
    min-height: 65px;
  }
`;

export const Row2 = styled.div`
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px;

  @media (max-width: 480px) {
    grid-template-columns: 1fr;
  }
`;

export const ModalActions = styled.div`
  display: flex;
  justify-content: flex-end;
  gap: 9px;
  margin-top: 22px;
`;

export const Button = styled.button<{ $variant?: 'solid' | 'danger' }>`
  font-size: 12.5px;
  font-weight: 600;
  cursor: pointer;
  border-radius: 9px;
  padding: 9px 17px;
  border: 1px solid var(--border-hairline);
  background: transparent;
  color: var(--text-secondary);

  &:hover {
    border-color: var(--text-secondary);
    color: var(--text-primary);
  }

  ${({ $variant, theme }) =>
    $variant === 'solid' &&
    `
    background: ${'var(--accent)'};
    border-color: ${'var(--accent)'};
    color: ${'var(--text-on-accent)'};
    font-weight: 700;
    &:hover { filter: brightness(1.08); color: ${'var(--text-on-accent)'}; }
  `}

  ${({ $variant, theme }) =>
    $variant === 'danger' &&
    `
    border-color: ${'var(--danger)'};
    color: ${'var(--danger)'};
    &:hover { background: ${'var(--danger)'}; color: #fff; }
  `}
`;

export const OutlineButton = styled.button`
  padding: 9px 18px;
  border-radius: 9px;
  background: transparent;
  border: 1px solid var(--border-strong);
  color: var(--text-primary);
  font-weight: 600;
  font-size: 12.5px;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  gap: 7px;

  &:hover {
    border-color: var(--accent);
    color: var(--accent);
  }
`;

export const Chip = styled.button<{ $active?: boolean }>`
  flex-shrink: 0;
  padding: 7px 15px;
  border-radius: 8px;
  background: ${({ $active, theme }) => ($active ? 'var(--accent)' : 'var(--surface-1)')};
  border: 1px solid ${({ $active, theme }) => ($active ? 'var(--accent)' : 'var(--border-hairline)')};
  color: ${({ $active, theme }) => ($active ? 'var(--text-on-accent)' : 'var(--text-secondary)')};
  font-size: 12.5px;
  font-weight: 600;
  cursor: pointer;
  white-space: nowrap;
`;

export const Dropzone = styled.div`
  margin-top: 12px;
  border: 1px dashed var(--border-strong);
  border-radius: 10px;
  padding: 16px;
  text-align: center;
  cursor: pointer;
  font-size: 12px;
  color: var(--text-tertiary);
  overflow: hidden;

  &:hover {
    border-color: var(--accent);
  }

  img {
    max-height: 110px;
    border-radius: 7px;
    margin-top: 8px;
  }

  input {
    display: none;
  }
`;

export const GalleryStrip = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 10px;
`;

export const GalleryThumb = styled.div`
  position: relative;
  width: 56px;
  height: 56px;
  border-radius: 7px;
  overflow: hidden;
  border: 1px solid var(--border-hairline);

  img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }

  button {
    position: absolute;
    top: 1px;
    right: 1px;
    background: rgba(0, 0, 0, 0.75);
    color: #fff;
    border: none;
    border-radius: 50%;
    width: 16px;
    height: 16px;
    font-size: 10px;
    cursor: pointer;
    line-height: 1;
  }
`;

export const TagChip = styled.span`
  display: inline-block;
  background: var(--surface-3);
  color: var(--text-secondary);
  font-size: 10.5px;
  padding: 3px 9px;
  border-radius: 8px;
  margin: 2px 3px 0 0;
`;

export const RarityChip = styled.span<{ $color: string }>`
  display: inline-block;
  font-size: 10px;
  padding: 3px 10px;
  border-radius: 8px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.4px;
  background: ${({ $color }) => $color};
  color: #0b0b0d !important;
`;
