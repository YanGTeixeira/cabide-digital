import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { useBlocker, useNavigate, useParams } from 'react-router-dom';
import styled from 'styled-components';
import type { Shirt, ShirtInput, UploadedImage } from '@/types';
import { SHIRT_MODELS, SHIRT_TYPES } from '@/utils/shirtHelpers';
import { useErrorText, useFeedback } from '@/contexts/FeedbackContext';
import { useT } from '@/contexts/LocaleContext';
import { useMyShirts, useSaveShirt, useShirt } from '@/hooks/shirts';
import { Button, ErrorState, Field, Input, Loading, PageHeader, Panel, Select, Textarea } from '@/components/ui';
import { PhotoInput } from '@/components/PhotoInput';

const MAX_GALLERY = 10;

const EMPTY: ShirtInput = {
  name: '', year: null, team: '', size: '', type: 'Primeira camisa', model: 'Manga curta', condition: '', tags: '', details: '',
  status: 'colecao', visibility: 'public', price: null, front: null, back: null, gallery: [], color: null,
};
const toInput = (s: Shirt) => Object.fromEntries(Object.keys(EMPTY).map((k) => [k, s[k as keyof ShirtInput]])) as unknown as ShirtInput;

const Form = styled.form`
  display: grid;
  gap: 20px;
  max-width: 820px;
  margin: 0 auto;
`;
const Photos = styled.div`
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(140px, 1fr));
  gap: 12px;
  margin-top: 14px;
`;
const Tip = styled.p`
  color: var(--ink-2);
`;
const Grid = styled.div`
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 16px;

  > .wide {
    grid-column: 1 / -1;
  }
  @media (max-width: 480px) {
    grid-template-columns: minmax(0, 1fr);
  }
`;
const Footer = styled.div`
  position: sticky;
  bottom: 0;
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 10px;
  padding: 14px 0;
  background: var(--bg);

  > p {
    flex-basis: 100%;
    color: var(--danger);
    font-weight: 600;
    text-align: right;
  }
  @media (max-width: 820px) {
    bottom: calc(var(--nav-height) + env(safe-area-inset-bottom));
  }
  /* no celular, voltar já é um gesto; sobra uma linha só de botões */
  @media (max-width: 480px) {
    button[type='button'] {
      display: none;
    }
  }
`;

export function ShirtFormPage() {
  const { id } = useParams();
  const query = useShirt(id);
  if (!id) return <ShirtForm />;
  if (query.isPending) return <Loading />;
  if (query.isError) return <ErrorState error={query.error} onRetry={query.refetch} />;
  return <ShirtForm shirt={query.data.shirt} />;
}

function ShirtForm({ shirt }: { shirt?: Shirt }) {
  const { t } = useT();
  const { notify, confirm } = useFeedback();
  const errorText = useErrorText();
  const navigate = useNavigate();
  const save = useSaveShirt(shirt?.id);
  const [draft, setDraft] = useState<ShirtInput>(() => (shirt ? toInput(shirt) : EMPTY));
  const [dirty, setDirty] = useState(false);
  const [uploads, setUploads] = useState(0);
  const [error, setError] = useState('');
  const leaving = useRef(false);

  const myShirts = useMyShirts();
  const teams = useMemo(() => [...new Set(myShirts.data?.map((s) => s.team).filter(Boolean))].sort(), [myShirts.data]);

  const update = (patch: Partial<ShirtInput>) => {
    setDraft((d) => ({ ...d, ...patch }));
    setDirty(true);
  };
  const text = (key: 'name' | 'team' | 'size' | 'condition' | 'tags' | 'details') => ({
    value: draft[key],
    onChange: (e: { target: { value: string } }) => update({ [key]: e.target.value }),
  });

  // rascunho não salvo: avisa ao trocar de tela e ao fechar a aba
  const blocker = useBlocker(({ currentLocation, nextLocation }) => dirty && !leaving.current && currentLocation.pathname !== nextLocation.pathname);
  useEffect(() => {
    if (blocker.state !== 'blocked') return;
    confirm({ message: t('shirtForm.leave'), confirmLabel: t('shirtForm.leaveConfirm') }).then((ok) => (ok ? blocker.proceed() : blocker.reset()));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [blocker.state]);
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const another = ((e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null)?.value === 'another';
    if (!draft.front) return setError(t('shirtForm.needFront'));
    if (!draft.name.trim()) return setError(t('shirtForm.needName'));
    setError('');
    try {
      const { shirt: saved } = await save.mutateAsync({ ...draft, price: draft.status === 'venda' ? draft.price : null });
      notify(t('shirtForm.saved'));
      setDirty(false);
      if (another) {
        // quem cataloga em série costuma repetir estes campos
        const { team, size, type, model, condition, visibility } = draft;
        setDraft({ ...EMPTY, team, size, type, model, condition, visibility });
        window.scrollTo({ top: 0 });
      } else {
        leaving.current = true;
        navigate(`/camisas/${saved.id}`, { replace: true });
      }
    } catch (err) {
      setError(errorText(err)); // o rascunho continua na tela
    }
  }

  const busy = save.isPending || uploads > 0;
  const trackUpload = (delta: 1 | -1) => setUploads((n) => n + delta);
  const addToGallery = (images: UploadedImage[]) => {
    setDraft((d) => ({ ...d, gallery: [...d.gallery, ...images.map((i) => i.url)].slice(0, MAX_GALLERY) }));
    setDirty(true);
  };

  return (
    <Form onSubmit={handleSubmit} noValidate>
      <PageHeader style={{ margin: 0 }}>
        <h1>{t(shirt ? 'shirtForm.titleEdit' : 'shirtForm.titleNew')}</h1>
      </PageHeader>

      <Panel>
        <h2>{t('shirtForm.photos')}</h2>
        <Tip>{t('shirtForm.photoTip')}</Tip>
        <Photos>
          <PhotoInput
            label={`${t('shirtForm.front')} *`}
            hint={t('shirtForm.addPhoto')}
            value={draft.front}
            onUploaded={([image]) => update({ front: image.url, color: image.color })}
            onBusyChange={trackUpload}
          />
          <PhotoInput
            label={t('shirtForm.back')}
            hint={t('shirtForm.addPhoto')}
            value={draft.back}
            onUploaded={([image]) => update({ back: image.url })}
            onRemove={() => update({ back: null })}
            onBusyChange={trackUpload}
          />
          {draft.gallery.map((url, i) => (
            <PhotoInput
              key={url}
              label={t('shirtDetail.photoN', { n: i + 1 })}
              hint={t('shirtForm.addPhoto')}
              value={url}
              onUploaded={([image]) => update({ gallery: draft.gallery.map((u) => (u === url ? image.url : u)) })}
              onRemove={() => update({ gallery: draft.gallery.filter((u) => u !== url) })}
              onBusyChange={trackUpload}
            />
          ))}
          {draft.gallery.length < MAX_GALLERY && (
            <PhotoInput
              multiple
              label={t('shirtForm.addDetail')}
              hint={`${draft.gallery.length}/${MAX_GALLERY}`}
              value={null}
              onUploaded={addToGallery}
              onBusyChange={trackUpload}
            />
          )}
        </Photos>
      </Panel>

      <Panel>
        <h2>{t('shirtForm.identity')}</h2>
        <Grid>
          <div className="wide">
            <Field label={`${t('shirtForm.name')} *`}>
              <Input {...text('name')} maxLength={120} placeholder={t('shirtForm.namePlaceholder')} />
            </Field>
          </div>
          <Field label={t('shirtForm.team')}>
            <Input {...text('team')} maxLength={80} list="teams" placeholder={t('shirtForm.teamPlaceholder')} />
          </Field>
          <datalist id="teams">
            {teams.map((team) => (
              <option key={team} value={team} />
            ))}
          </datalist>
          <Field label={t('shirtForm.year')}>
            <Input
              type="number"
              inputMode="numeric"
              value={draft.year ?? ''}
              onChange={(e) => update({ year: e.target.value ? parseInt(e.target.value, 10) : null })}
              placeholder={t('shirtForm.yearPlaceholder')}
            />
          </Field>
          <Field label={t('shirtForm.type')}>
            <Select value={draft.type} onChange={(e) => update({ type: e.target.value })}>
              {SHIRT_TYPES.map((v) => (
                <option key={v} value={v}>
                  {t(`type.${v}`)}
                </option>
              ))}
            </Select>
          </Field>
          <Field label={t('shirtForm.model')}>
            <Select value={draft.model} onChange={(e) => update({ model: e.target.value })}>
              {SHIRT_MODELS.map((v) => (
                <option key={v} value={v}>
                  {t(`model.${v}`)}
                </option>
              ))}
            </Select>
          </Field>
        </Grid>
      </Panel>

      <Panel>
        <h2>{t('shirtForm.story')}</h2>
        <Grid>
          <Field label={t('shirtForm.size')}>
            <Input {...text('size')} maxLength={20} placeholder={t('shirtForm.sizePlaceholder')} />
          </Field>
          <Field label={t('shirtForm.condition')}>
            <Input {...text('condition')} maxLength={80} placeholder={t('shirtForm.conditionPlaceholder')} />
          </Field>
          <div className="wide">
            <Field label={t('shirtForm.details')}>
              <Textarea {...text('details')} maxLength={3000} placeholder={t('shirtForm.detailsPlaceholder')} />
            </Field>
          </div>
          <div className="wide">
            <Field label={t('shirtForm.tags')}>
              <Input {...text('tags')} maxLength={300} placeholder={t('shirtForm.tagsPlaceholder')} />
            </Field>
          </div>
        </Grid>
      </Panel>

      <Panel>
        <h2>{t('shirtForm.sharing')}</h2>
        <Grid>
          <Field label={t('visibility.label')}>
            <Select value={draft.visibility} onChange={(e) => update({ visibility: e.target.value as ShirtInput['visibility'] })}>
              {(['public', 'friends', 'private'] as const).map((v) => (
                <option key={v} value={v}>
                  {t(`visibility.${v}`)}
                </option>
              ))}
            </Select>
          </Field>
          <Field label={t('shirtForm.status')}>
            <Select value={draft.status} onChange={(e) => update({ status: e.target.value as ShirtInput['status'] })}>
              {(['colecao', 'venda', 'troca'] as const).map((v) => (
                <option key={v} value={v}>
                  {t(`status.${v}`)}
                </option>
              ))}
            </Select>
          </Field>
          {draft.status === 'venda' && (
            <Field label={t('shirtForm.price')}>
              <Input
                type="number"
                inputMode="decimal"
                min={0}
                step="0.01"
                value={draft.price ?? ''}
                onChange={(e) => update({ price: e.target.value ? Number(e.target.value) : null })}
                placeholder={t('shirtForm.pricePlaceholder')}
              />
            </Field>
          )}
        </Grid>
      </Panel>

      <Footer>
        {error && <p role="alert">{error}</p>}
        <Button type="button" $variant="quiet" onClick={() => navigate(-1)}>
          {t('common.cancel')}
        </Button>
        {/* primeiro no DOM porque Enter aciona o primeiro submit; "order" o leva pro fim */}
        <Button $variant="solid" value="save" disabled={busy} style={{ order: 2 }}>
          {save.isPending ? t('common.saving') : t('common.save')}
        </Button>
        {!shirt && (
          <Button value="another" disabled={busy}>
            {t('shirtForm.saveAnother')}
          </Button>
        )}
      </Footer>
    </Form>
  );
}
