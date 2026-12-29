import { useState, type DragEvent, type ReactNode } from 'react';
import styled from 'styled-components';
import type { UploadedImage } from '@/types';
import * as api from '@/utils/api';
import { useFeedback } from '@/contexts/FeedbackContext';
import { useT } from '@/contexts/LocaleContext';
import { CameraIcon, CloseIcon } from '@/components/icons';

const Wrap = styled.div`
  position: relative;
`;
const Drop = styled.label<{ $over: boolean }>`
  display: grid;
  place-content: center;
  justify-items: center;
  gap: 8px;
  aspect-ratio: 4 / 5;
  padding: 12px;
  overflow: hidden;
  border: 1.5px dashed ${({ $over }) => ($over ? 'var(--accent-text)' : 'var(--steel)')};
  border-radius: var(--radius);
  background: ${({ $over }) => ($over ? 'var(--accent-soft)' : 'var(--surface)')};
  color: var(--ink-2);
  font-size: var(--text-sm);
  text-align: center;
  cursor: pointer;

  &:hover {
    border-color: var(--accent-text);
  }
  &:focus-within {
    outline: 2px solid var(--accent-text);
    outline-offset: 2px;
  }
  &:has(img) {
    padding: 0;
    border-style: solid;
    border-color: transparent;
  }
  img {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    object-fit: cover;
    border-radius: var(--radius);
  }
`;
const Remove = styled.button`
  position: absolute;
  top: 6px;
  right: 6px;
  display: grid;
  place-items: center;
  width: 34px;
  height: 34px;
  border: 0;
  border-radius: 50%;
  background: rgba(15, 23, 29, 0.72);
  color: #fff;
`;

interface PhotoInputProps {
  label: string;
  hint: ReactNode;
  value: string | null;
  multiple?: boolean;
  onUploaded: (images: UploadedImage[]) => void;
  onRemove?: () => void;
  /** Avisa o formulário pra não salvar no meio de um envio. */
  onBusyChange: (delta: 1 | -1) => void;
}

export function PhotoInput({ label, hint, value, multiple, onUploaded, onRemove, onBusyChange }: PhotoInputProps) {
  const { t } = useT();
  const { notifyError } = useFeedback();
  const [over, setOver] = useState(false);
  const [busy, setBusy] = useState(false);

  async function upload(files: File[]) {
    const images = files.filter((f) => f.type.startsWith('image/')).slice(0, multiple ? undefined : 1);
    if (!images.length || busy) return;
    setBusy(true);
    onBusyChange(1);
    // uma foto ruim não descarta as outras
    const results = await Promise.allSettled(images.map(api.uploadImage));
    const done = results.flatMap((r) => (r.status === 'fulfilled' ? [r.value] : []));
    const failed = results.find((r) => r.status === 'rejected');
    if (done.length) onUploaded(done);
    if (failed) notifyError(failed.reason);
    setBusy(false);
    onBusyChange(-1);
  }

  function handleDrop(e: DragEvent) {
    e.preventDefault();
    setOver(false);
    upload([...e.dataTransfer.files]);
  }

  return (
    <Wrap>
      <Drop
        $over={over}
        onDrop={handleDrop}
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
      >
        <input
          className="sr-only"
          type="file"
          accept="image/*"
          multiple={multiple}
          aria-label={label}
          onChange={(e) => {
            upload([...(e.target.files ?? [])]);
            e.target.value = '';
          }}
        />
        {value && !busy ? (
          <img src={api.mediaUrl(value)} alt="" />
        ) : (
          <>
            <CameraIcon size={26} />
            <strong>{label}</strong>
            <span role="status">{busy ? t('shirtForm.uploading') : hint}</span>
          </>
        )}
      </Drop>
      {value && onRemove && !busy && (
        <Remove type="button" onClick={onRemove} aria-label={`${t('common.remove')}: ${label}`}>
          <CloseIcon size={16} />
        </Remove>
      )}
    </Wrap>
  );
}
