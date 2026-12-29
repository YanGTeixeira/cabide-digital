import { useRef, useState, type FormEvent } from 'react';
import styled from 'styled-components';
import type { RoomMedia, StoryInput } from '@/types';
import * as api from '@/utils/api';
import { parseUrl, playerOf, siteOf } from '@/utils/media';
import { useFeedback } from '@/contexts/FeedbackContext';
import { useT } from '@/contexts/LocaleContext';
import { useLeaveGuard } from '@/hooks/useLeaveGuard';
import { Button, Field, IconButton, Input, Textarea } from '@/components/ui';
import { ArrowLeftIcon, CameraIcon, CloseIcon, LinkIcon, PlayIcon } from '@/components/icons';

const MAX = 24;
const Form = styled.form`
  display: grid;
  gap: 18px;

  textarea {
    field-sizing: content;
    max-height: 50vh;
  }
  small {
    color: var(--ink-2);
    font-size: var(--text-sm);
  }
  [role='alert'] {
    margin: 0;
    color: var(--danger);
    font-weight: 600;
  }
`;
const Row = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;

  input {
    flex: 1 1 200px;
  }
`;
const Pick = styled.label`
  display: inline-flex;
  align-items: center;
  justify-self: start;
  gap: 8px;
  min-height: 42px;
  padding: 0 18px;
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
const List = styled.ol`
  display: grid;
  gap: 14px;
  margin: 0;
  padding: 0;
  list-style: none;

  li {
    display: grid;
    grid-template-columns: 76px minmax(0, 1fr);
    align-items: start;
    gap: 4px 12px;
  }
  .thumb {
    display: grid;
    place-items: center;
    width: 76px;
    height: 64px;
    overflow: hidden;
    border-radius: var(--radius-photo);
    background: var(--surface-2);
    color: var(--ink-2);
  }
  img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }
  small {
    display: block;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  li > div:last-child {
    display: flex;
    align-items: center;
    grid-column: 2;
  }
`;

interface Props {
  initial: StoryInput;
  save: { mutateAsync: (input: StoryInput) => Promise<unknown>; isPending: boolean };
  /** Do que se fala: muda só os textos de ajuda. */
  about: 'story' | 'sponsors';
  onDone: () => void;
}

/** Edita texto curto, história, fotos e links, no lugar onde são lidos: a camisa de uma sala ou um patrocinador. */
export function StoryEditor({ initial, save, about, onDone }: Props) {
  const { t } = useT();
  const { notify, notifyError, confirm } = useFeedback();
  const [draft, setDraft] = useState<StoryInput>({ text: initial.text, story: initial.story, media: initial.media });
  const [dirty, setDirty] = useState(false);
  const [link, setLink] = useState('');
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false);
  const leaving = useRef(false);
  useLeaveGuard(dirty, leaving);
  const { media } = draft;

  const update = (patch: Partial<StoryInput> | ((d: StoryInput) => Partial<StoryInput>)) => {
    setDraft((d) => ({ ...d, ...(typeof patch === 'function' ? patch(d) : patch) }));
    setDirty(true);
    setError('');
  };
  const change = (i: number, patch: Partial<RoomMedia>) => update({ media: media.map((m, j) => (j === i ? { ...m, ...patch } : m)) });
  function move(from: number, by: number) {
    const list = [...media];
    [list[from], list[from + by]] = [list[from + by], list[from]];
    update({ media: list });
  }

  async function addPhotos(files: File[]) {
    const images = files.filter((f) => f.type.startsWith('image/')).slice(0, MAX - media.length);
    if (images.length < files.length) setError(t('story.full24', { n: MAX }));
    if (!images.length) return;
    setSending(true);
    // uma foto ruim não descarta as outras
    const results = await Promise.allSettled(images.map(api.uploadImage));
    const done = results.flatMap((r) => (r.status === 'fulfilled' ? [{ kind: 'photo' as const, url: r.value.url, thumb: r.value.thumb, caption: '' }] : []));
    const failed = results.find((r) => r.status === 'rejected');
    if (done.length) update((d) => ({ media: [...d.media, ...done] }));
    if (failed) notifyError(failed.reason);
    setSending(false);
  }
  /** Devolve a lista com o link que está no campo, ou nada se ele não serve. */
  function withLink(): RoomMedia[] | null {
    if (!link.trim()) return media;
    const url = (parseUrl(link) ?? parseUrl(`https://${link.trim()}`))?.href; // muita gente cola sem o https
    const problem = !url ? t('story.badLink') : media.some((m) => m.url === url) ? t('story.repeated') : media.length >= MAX ? t('story.full24', { n: MAX }) : '';
    if (problem) {
      setError(problem);
      return null;
    }
    return [...media, { kind: 'link', url: url!, thumb: null, caption: '' }];
  }
  function addLink() {
    const list = withLink();
    if (!list || list === media) return;
    update({ media: list });
    setLink('');
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    const list = withLink(); // colou e já mandou salvar
    if (!list) return;
    try {
      await save.mutateAsync({ ...draft, media: list });
    } catch {
      return; // o aviso já apareceu e o rascunho continua na tela
    }
    leaving.current = true;
    notify(t('story.saved'));
    onDone();
  }
  async function cancel() {
    if (dirty && !(await confirm({ message: t('shirtForm.leave'), confirmLabel: t('shirtForm.leaveConfirm') }))) return;
    onDone();
  }

  return (
    <Form onSubmit={submit} noValidate>
      <Field label={t(`${about}.plaque`)}>
        <Textarea value={draft.text} maxLength={600} onChange={(e) => update({ text: e.target.value })} style={{ minHeight: 90 }} />
        <small>{t(`${about}.plaqueHint`)}</small>
      </Field>
      <Field label={t('story.text')}>
        <Textarea value={draft.story} maxLength={6000} placeholder={t(`${about}.textPlaceholder`)} onChange={(e) => update({ story: e.target.value })} style={{ minHeight: 150 }} />
      </Field>
      <h3>{t('story.media')}</h3>
      {media.length > 0 && (
        <List>
          {media.map((m, i) => {
            const player = m.kind === 'link' ? playerOf(m.url) : null;
            const cover = m.kind === 'photo' ? api.mediaUrl(m.thumb!) : player?.thumb;
            const name = m.caption || (m.kind === 'photo' ? t('shirtDetail.photoN', { n: i + 1 }) : siteOf(m.url));
            return (
              <li key={m.url}>
                <span className="thumb">{cover ? <img src={cover} alt="" referrerPolicy="no-referrer" /> : player ? <PlayIcon size={22} /> : <LinkIcon size={22} />}</span>
                <div>
                  <Input value={m.caption} maxLength={300} aria-label={`${t('story.caption')}: ${name}`} placeholder={t('story.captionPlaceholder')} onChange={(e) => change(i, { caption: e.target.value })} />
                  {m.kind === 'link' && <small>{m.url}</small>}
                </div>
                <div>
                  <IconButton type="button" disabled={!i} aria-label={`${t('story.up')}: ${name}`} onClick={() => move(i, -1)} style={{ transform: 'rotate(90deg)' }}>
                    <ArrowLeftIcon />
                  </IconButton>
                  <IconButton type="button" disabled={i === media.length - 1} aria-label={`${t('story.down')}: ${name}`} onClick={() => move(i, 1)} style={{ transform: 'rotate(-90deg)' }}>
                    <ArrowLeftIcon />
                  </IconButton>
                  <IconButton type="button" aria-label={`${t('common.remove')}: ${name}`} onClick={() => update({ media: media.filter((_, j) => j !== i) })}>
                    <CloseIcon />
                  </IconButton>
                </div>
              </li>
            );
          })}
        </List>
      )}
      <Pick>
        <input
          className="sr-only"
          type="file"
          accept="image/*"
          multiple
          disabled={sending}
          onChange={(e) => {
            void addPhotos([...(e.target.files ?? [])]);
            e.target.value = '';
          }}
        />
        <CameraIcon size={20} />
        <span role="status">{t(sending ? 'shirtForm.uploading' : 'story.addPhotos')}</span>
      </Pick>
      <Field label={t('story.linkLabel')}>
        <Row>
          <Input
            type="url"
            inputMode="url"
            value={link}
            placeholder={t('story.linkPlaceholder')}
            onChange={(e) => {
              setLink(e.target.value);
              setDirty(true);
              setError('');
            }}
            onKeyDown={(e) => {
              if (e.key !== 'Enter') return;
              e.preventDefault();
              addLink();
            }}
          />
          <Button type="button" onClick={addLink}>
            {t('story.addLink')}
          </Button>
        </Row>
      </Field>
      {error && <p role="alert">{error}</p>}
      <Row>
        <Button $variant="solid" disabled={save.isPending || sending}>
          {t('common.save')}
        </Button>
        <Button type="button" $variant="quiet" onClick={cancel}>
          {t('common.cancel')}
        </Button>
      </Row>
    </Form>
  );
}
