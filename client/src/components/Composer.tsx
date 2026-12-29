import { useRef, useState, type ClipboardEvent, type FormEvent } from 'react';
import styled from 'styled-components';
import type { PostInput, UploadedImage } from '@/types';
import * as api from '@/utils/api';
import { useUser } from '@/contexts/AuthContext';
import { useFeedback } from '@/contexts/FeedbackContext';
import { useT } from '@/contexts/LocaleContext';
import { useCreatePost } from '@/hooks/posts';
import { useMyShirts } from '@/hooks/shirts';
import { Avatar, Button, Select } from '@/components/ui';
import { CameraIcon, CloseIcon } from '@/components/icons';

const Form = styled.form`
  display: grid;
  gap: 12px;
  padding: 14px 16px;
  border-radius: var(--radius-lg);
  background: var(--surface);

  .top {
    display: flex;
    gap: 12px;
  }
  textarea {
    flex: 1;
    min-width: 0;
    min-height: 40px;
    max-height: 320px;
    padding: 9px 0;
    border: 0;
    outline: 0;
    background: none;
    font-size: 1rem;
    line-height: 1.4;
    resize: none;
    field-sizing: content;
  }
  textarea::placeholder {
    color: var(--ink-2);
  }
  &:focus-within {
    box-shadow: inset 0 0 0 1px var(--steel);
  }
  .tools {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
  }
  .tools select {
    flex: 1 1 130px;
    width: auto;
    min-width: 0;
    min-height: 42px;
    padding-block: 0;
    font-size: var(--text-md);
  }
  .tools > button {
    margin-left: auto;
  }
`;
const PhotoPick = styled.label`
  display: inline-flex;
  align-items: center;
  gap: 8px;
  min-height: 42px;
  padding: 0 14px;
  border: 1px solid var(--steel);
  border-radius: var(--radius);
  font-weight: 600;
  cursor: pointer;

  &:hover {
    background: var(--surface-2);
  }
  &:focus-within {
    outline: 2px solid var(--accent-text);
    outline-offset: 2px;
  }
`;
const Photos = styled.ul`
  display: flex;
  gap: 8px;
  margin: 0;
  padding: 0;
  list-style: none;

  li {
    position: relative;
    width: 84px;
    height: 84px;
  }
  img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    border-radius: var(--radius-photo);
  }
  button {
    position: absolute;
    top: 4px;
    right: 4px;
    display: grid;
    place-items: center;
    width: 30px;
    height: 30px;
    padding: 0;
    border: 0;
    border-radius: 50%;
    background: rgba(15, 23, 29, 0.72);
    color: #fff;
  }
`;
const MAX = 4;

/** Fechado, é só um convite; abre ao tocar e guarda o que foi escrito até publicar. */
export function Composer() {
  const { t } = useT();
  const user = useUser();
  const { notify, notifyError } = useFeedback();
  const shirts = useMyShirts();
  const create = useCreatePost();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [photos, setPhotos] = useState<UploadedImage[]>([]);
  const [shirt, setShirt] = useState('');
  const [visibility, setVisibility] = useState<PostInput['visibility']>('public');
  const [busy, setBusy] = useState(false);
  const field = useRef<HTMLTextAreaElement>(null);

  async function add(files: File[]) {
    const images = files.filter((f) => f.type.startsWith('image/'));
    if (!images.length || busy) return;
    if (photos.length + images.length > MAX) notify(t('post.limit'));
    setBusy(true);
    // uma foto ruim não descarta as outras
    const results = await Promise.allSettled(images.slice(0, MAX - photos.length).map(api.uploadImage));
    setPhotos((now) => [...now, ...results.flatMap((r) => (r.status === 'fulfilled' ? [r.value] : []))]);
    const failed = results.find((r) => r.status === 'rejected');
    if (failed) notifyError(failed.reason);
    setBusy(false);
  }
  function handlePaste(e: ClipboardEvent) {
    const files = [...e.clipboardData.files];
    if (!files.length) return;
    e.preventDefault();
    add(files);
  }
  const empty = !text.trim() && !photos.length && !shirt;
  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (empty || busy || create.isPending) return;
    create.mutate(
      { text: text.trim(), photos: photos.map((p) => p.url), shirt: shirt || null, visibility },
      {
        onSuccess: () => {
          setText('');
          setPhotos([]);
          setShirt('');
          setOpen(false);
          field.current?.blur();
          notify(t('post.published'));
        },
      }
    );
  }

  return (
    <Form onSubmit={handleSubmit}>
      <div className="top">
        <Avatar person={user} />
        <textarea
          ref={field}
          rows={1}
          value={text}
          maxLength={2000}
          placeholder={t('post.placeholder')}
          aria-label={t('post.placeholder')}
          onFocus={() => setOpen(true)}
          onChange={(e) => setText(e.target.value)}
          onPaste={handlePaste}
        />
      </div>
      {photos.length > 0 && (
        <Photos>
          {photos.map((p, i) => (
            <li key={p.url}>
              <img src={api.mediaUrl(p.thumb)} alt="" />
              <button type="button" onClick={() => setPhotos(photos.filter((x) => x !== p))} aria-label={`${t('common.remove')}: ${t('post.photo', { n: i + 1 })}`}>
                <CloseIcon size={15} />
              </button>
            </li>
          ))}
        </Photos>
      )}
      {(open || !empty) && (
        <div className="tools">
          <PhotoPick>
            <CameraIcon size={19} />
            <span role="status">{busy ? t('shirtForm.uploading') : t('post.addPhoto')}</span>
            <input
              className="sr-only"
              type="file"
              accept="image/*"
              multiple
              disabled={busy}
              onChange={(e) => {
                add([...(e.target.files ?? [])]);
                e.target.value = '';
              }}
            />
          </PhotoPick>
          {!!shirts.data?.length && (
            <Select value={shirt} onChange={(e) => setShirt(e.target.value)} aria-label={t('post.addShirt')}>
              <option value="">{t('post.addShirt')}</option>
              {shirts.data.map((s) => (
                <option key={s.id} value={s.id}>
                  {[s.name, s.year].filter(Boolean).join(', ')}
                </option>
              ))}
            </Select>
          )}
          <Select value={visibility} onChange={(e) => setVisibility(e.target.value as PostInput['visibility'])} aria-label={t('visibility.label')}>
            <option value="public">{t('visibility.public')}</option>
            <option value="friends">{t('visibility.friends')}</option>
          </Select>
          <Button $variant="solid" disabled={empty || busy || create.isPending}>
            {t('post.publish')}
          </Button>
        </div>
      )}
    </Form>
  );
}
