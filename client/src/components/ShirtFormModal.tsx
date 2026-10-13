import { useEffect, useState } from 'react';
import type { NewShirtInput, Shirt } from '@/types';
import { SHIRT_MODELS, SHIRT_TYPES } from '@/utils/shirtHelpers';
import { compressImage } from '@/utils/image';
import { Overlay, ModalBox, CloseX, Field, Row2, ModalActions, Button, Dropzone, GalleryStrip, GalleryThumb } from '@/components/ui';
import { CloseIcon } from '@/components/icons';
import { useT } from '@/contexts/LocaleContext';

const EMPTY_DRAFT: NewShirtInput = {
  name: '',
  year: null,
  team: '',
  size: '',
  type: 'Primeira camisa',
  model: 'Manga curta',
  condition: '',
  tags: '',
  details: '',
  status: 'colecao',
  price: null,
  front: null,
  back: null,
  gallery: [],
  color: null,
};

interface ShirtFormModalProps {
  open: boolean;
  editing: Shirt | null;
  onClose: () => void;
  onSave: (input: NewShirtInput) => void;
}

export function ShirtFormModal({ open, editing, onClose, onSave }: ShirtFormModalProps) {
  const { t } = useT();
  const [draft, setDraft] = useState<NewShirtInput>(EMPTY_DRAFT);

  useEffect(() => {
    if (open) setDraft(editing ? { ...editing } : EMPTY_DRAFT);
  }, [open, editing]);

  function update<K extends keyof NewShirtInput>(key: K, value: NewShirtInput[K]) {
    setDraft((d) => ({ ...d, [key]: value }));
  }

  async function handleFrontFile(file: File) {
    const res = await compressImage(file, 1000);
    update('front', res.dataUrl);
    update('color', res.color);
  }
  async function handleBackFile(file: File) {
    const res = await compressImage(file, 1000);
    update('back', res.dataUrl);
  }
  async function handleGalleryFiles(files: FileList) {
    const remaining = Math.max(0, 10 - draft.gallery.length);
    const list = Array.from(files).slice(0, remaining);
    const compressed = await Promise.all(list.map((f) => compressImage(f, 700)));
    update('gallery', [...draft.gallery, ...compressed.map((c) => c.dataUrl)]);
  }

  function handleSave() {
    if (!draft.name.trim()) {
      alert(t('shirtForm.alertName'));
      return;
    }
    if (!draft.front) {
      alert(t('shirtForm.alertFront'));
      return;
    }
    onSave({
      ...draft,
      name: draft.name.trim(),
      team: draft.team.trim(),
      size: draft.size.trim(),
      condition: draft.condition.trim(),
      tags: draft.tags.trim(),
      details: draft.details.trim(),
      price: draft.status === 'venda' ? draft.price : null,
    });
    onClose();
  }

  return (
    <Overlay $open={open}>
      <ModalBox>
        <CloseX onClick={onClose}>
          <CloseIcon size={16} />
        </CloseX>
        <h2>{editing ? t('shirtForm.titleEdit') : t('shirtForm.titleNew')}</h2>

        <Field>
          <label>{t('shirtForm.frontLabel')}</label>
          <Dropzone onClick={() => document.getElementById('front-input')?.click()}>
            {draft.front ? <img src={draft.front} alt="frente" /> : t('shirtForm.frontPlaceholder')}
            <input
              id="front-input"
              type="file"
              accept="image/*"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) handleFrontFile(f);
                e.target.value = '';
              }}
            />
          </Dropzone>
        </Field>

        <Field>
          <label>{t('shirtForm.backLabel')}</label>
          <Dropzone onClick={() => document.getElementById('back-input')?.click()}>
            {draft.back ? <img src={draft.back} alt="costas" /> : t('shirtForm.backPlaceholder')}
            <input
              id="back-input"
              type="file"
              accept="image/*"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) handleBackFile(f);
                e.target.value = '';
              }}
            />
          </Dropzone>
        </Field>

        <Field>
          <label>{t('shirtForm.galleryLabel')}</label>
          <Dropzone onClick={() => document.getElementById('gallery-input')?.click()}>
            {t('shirtForm.galleryPlaceholder')}
            <input
              id="gallery-input"
              type="file"
              accept="image/*"
              multiple
              onChange={(e) => {
                if (e.target.files?.length) handleGalleryFiles(e.target.files);
                e.target.value = '';
              }}
            />
          </Dropzone>
          <GalleryStrip>
            {draft.gallery.map((src, i) => (
              <GalleryThumb key={i}>
                <img src={src} alt={`detalhe ${i + 1}`} />
                <button onClick={() => update('gallery', draft.gallery.filter((_, idx) => idx !== i))}>✕</button>
              </GalleryThumb>
            ))}
          </GalleryStrip>
        </Field>

        <Row2>
          <Field>
            <label>{t('shirtForm.name')}</label>
            <input type="text" placeholder={t('shirtForm.namePlaceholder')} value={draft.name} onChange={(e) => update('name', e.target.value)} />
          </Field>
          <Field>
            <label>{t('shirtForm.year')}</label>
            <input
              type="number"
              placeholder={t('shirtForm.yearPlaceholder')}
              value={draft.year ?? ''}
              onChange={(e) => update('year', e.target.value ? parseInt(e.target.value, 10) : null)}
            />
          </Field>
        </Row2>

        <Row2>
          <Field>
            <label>{t('shirtForm.team')}</label>
            <input type="text" placeholder={t('shirtForm.teamPlaceholder')} value={draft.team} onChange={(e) => update('team', e.target.value)} />
          </Field>
          <Field>
            <label>{t('shirtForm.size')}</label>
            <input type="text" placeholder={t('shirtForm.sizePlaceholder')} value={draft.size} onChange={(e) => update('size', e.target.value)} />
          </Field>
        </Row2>

        <Row2>
          <Field>
            <label>{t('shirtForm.type')}</label>
            <select value={draft.type} onChange={(e) => update('type', e.target.value)}>
              {SHIRT_TYPES.map((ty) => (
                <option key={ty}>{ty}</option>
              ))}
            </select>
          </Field>
          <Field>
            <label>{t('shirtForm.model')}</label>
            <select value={draft.model} onChange={(e) => update('model', e.target.value)}>
              {SHIRT_MODELS.map((m) => (
                <option key={m}>{m}</option>
              ))}
            </select>
          </Field>
        </Row2>

        <Field>
          <label>{t('shirtForm.condition')}</label>
          <input
            type="text"
            placeholder={t('shirtForm.conditionPlaceholder')}
            value={draft.condition}
            onChange={(e) => update('condition', e.target.value)}
          />
        </Field>
        <Field>
          <label>{t('shirtForm.tags')}</label>
          <input
            type="text"
            placeholder={t('shirtForm.tagsPlaceholder')}
            value={draft.tags}
            onChange={(e) => update('tags', e.target.value)}
          />
        </Field>
        <Field>
          <label>{t('shirtForm.details')}</label>
          <textarea
            placeholder={t('shirtForm.detailsPlaceholder')}
            value={draft.details}
            onChange={(e) => update('details', e.target.value)}
          />
        </Field>

        <Row2>
          <Field>
            <label>{t('shirtForm.status')}</label>
            <select value={draft.status} onChange={(e) => update('status', e.target.value as NewShirtInput['status'])}>
              <option value="colecao">{t('status.colecao')}</option>
              <option value="venda">{t('status.venda')}</option>
              <option value="troca">{t('status.tradeAvailable')}</option>
            </select>
          </Field>
          {draft.status === 'venda' && (
            <Field>
              <label>{t('shirtForm.price')}</label>
              <input type="number" placeholder={t('shirtForm.pricePlaceholder')} value={draft.price ?? ''} onChange={(e) => update('price', e.target.value)} />
            </Field>
          )}
        </Row2>

        <ModalActions>
          <Button onClick={onClose}>{t('common.cancel')}</Button>
          <Button $variant="solid" onClick={handleSave}>
            {t('shirtForm.submit')}
          </Button>
        </ModalActions>
      </ModalBox>
    </Overlay>
  );
}
