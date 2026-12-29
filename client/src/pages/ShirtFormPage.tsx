import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import styled from 'styled-components';
import type { Shirt, ShirtInput, UploadedImage, Wish } from '@/types';
import { EDITIONS, RARITIES, SHIRT_MODELS, SHIRT_TYPES } from '@/utils/shirtHelpers';
import { useErrorText, useFeedback } from '@/contexts/FeedbackContext';
import { useLeaveGuard } from '@/hooks/useLeaveGuard';
import { useT } from '@/contexts/LocaleContext';
import { useUser } from '@/contexts/AuthContext';
import { useMyShirts, useSaveShirt, useShirt } from '@/hooks/shirts';
import { useSponsors } from '@/hooks/sponsors';
import { useDeleteWish, useWishes } from '@/hooks/wishes';
import { slug, splitList } from '@/utils/format';
import { Button, ErrorState, Field, Input, Loading, PageHeader, Panel, Select, Textarea } from '@/components/ui';
import { RecordFields } from '@/components/RecordFields';
import { useWishName } from '@/components/WishTile';
import { PhotoInput } from '@/components/PhotoInput';

const MAX_GALLERY = 10;

const EMPTY: ShirtInput = {
  name: '', year: null, team: '', size: '', type: 'Primeira camisa', model: 'Manga curta', condition: '', tags: '', details: '',
  status: 'colecao', visibility: 'public', price: null, front: null, back: null, gallery: [], color: null,
  edition: '', rarity: '', grade: null, maker: '', sponsors: '', player: '', number: '',
  autographs: [], matches: [], provenance: { from: '', how: '', date: '', notes: '' }, paid: null, worth: null, receipts: [],
  privacy: { provenance: 'private', value: 'private', certificates: 'private' },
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
const Suggested = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 8px;

  button {
    min-height: 36px;
    padding: 0 12px;
    border: 1px dashed var(--steel);
    border-radius: 18px;
    background: none;
    color: var(--ink-2);
    font-size: var(--text-sm);
    font-weight: 600;
  }
  button:hover {
    background: var(--surface-2);
    color: var(--ink);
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
  const wishId = useSearchParams()[0].get('desejo');
  const query = useShirt(id);
  if (!id) return wishId ? <FromWish id={wishId} /> : <ShirtForm />;
  if (query.isPending) return <Loading />;
  if (query.isError) return <ErrorState error={query.error} onRetry={query.refetch} />;
  return <ShirtForm shirt={query.data.shirt} />;
}

/** "Consegui!": o cadastro já vem com o que a pessoa procurava. */
function FromWish({ id }: { id: string }) {
  const query = useWishes(useUser().id);
  if (query.isPending) return <Loading />;
  return <ShirtForm wish={query.data?.wishes.find((w) => w.id === id)} />;
}

function ShirtForm({ shirt, wish }: { shirt?: Shirt; wish?: Wish }) {
  const { t } = useT();
  const { notify, confirm } = useFeedback();
  const errorText = useErrorText();
  const navigate = useNavigate();
  const save = useSaveShirt(shirt?.id);
  const { wishName } = useWishName();
  const fulfill = useDeleteWish();
  const pending = useRef(wish?.id); // sai da lista de procuradas quando a camisa for salva
  const [draft, setDraft] = useState<ShirtInput>(() => (shirt ? toInput(shirt) : wish ? { ...EMPTY, name: wishName(wish), team: wish.team, year: wish.year, type: wish.type, size: wish.size } : EMPTY));
  const [dirty, setDirty] = useState(false);
  const [uploads, setUploads] = useState(0);
  const [error, setError] = useState('');
  const [round, setRound] = useState(0); // recomeça as partes opcionais a cada camisa em série
  const leaving = useRef(false);

  const myShirts = useMyShirts();
  // sugere o que a pessoa já usou, pra não nascerem duas grafias do mesmo nome
  const known = useMemo(() => {
    const list = (values: string[]) => [...new Set(values.filter(Boolean))].sort();
    const shirts = myShirts.data ?? [];
    return { teams: list(shirts.map((s) => s.team)), makers: list(shirts.map((s) => s.maker)), players: list(shirts.flatMap((s) => [s.player, ...s.signers])) };
  }, [myShirts.data]);

  const update = (patch: Partial<ShirtInput>) => {
    setDraft((d) => ({ ...d, ...patch }));
    setDirty(true);
  };
  const text = (key: 'name' | 'team' | 'size' | 'condition' | 'tags' | 'details' | 'maker' | 'sponsors' | 'player' | 'number') => ({
    value: draft[key],
    onChange: (e: { target: { value: string } }) => update({ [key]: e.target.value }),
  });

  const sponsors = useSponsors(useUser().id).data;
  const suggested = useMemo(() => {
    const used = new Set(splitList(draft.sponsors).map(slug));
    // os mais usados primeiro, só os que ainda cabem no campo
    return [...(sponsors ?? [])]
      .sort((a, b) => b.shirts.length - a.shirts.length)
      .filter((s) => !used.has(s.slug) && draft.sponsors.length + s.name.length + 2 <= 200)
      .slice(0, 8)
      .map((s) => s.name);
  }, [sponsors, draft.sponsors]);

  useLeaveGuard(dirty, leaving);

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const another = ((e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null)?.value === 'another';
    if (!draft.front) return setError(t('shirtForm.needFront'));
    if (!draft.name.trim()) return setError(t('shirtForm.needName'));
    if (draft.autographs.some((a) => !a.signer.trim())) return setError(t('autographs.needSigner'));
    setError('');
    try {
      const { shirt: saved } = await save.mutateAsync({ ...draft, price: draft.status === 'venda' ? draft.price : null });
      notify(t('shirtForm.saved'));
      setDirty(false);
      if (pending.current) fulfill.mutate(pending.current);
      pending.current = undefined;
      if (another) {
        // quem cataloga em série costuma repetir estes campos
        const { team, size, type, model, maker, edition, visibility, privacy } = draft;
        setDraft({ ...EMPTY, team, size, type, model, maker, edition, visibility, privacy });
        setRound((n) => n + 1);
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
          {(['teams', 'makers', 'players'] as const).map((id) => (
            <datalist key={id} id={id}>
              {known[id].map((value) => (
                <option key={value} value={value} />
              ))}
            </datalist>
          ))}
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
          <Field label={t('record.maker')}>
            <Input {...text('maker')} maxLength={60} list="makers" placeholder={t('record.makerPlaceholder')} />
          </Field>
          <div>
            <Field label={t('record.sponsors')}>
              <Input {...text('sponsors')} maxLength={200} placeholder={t('sponsors.formPlaceholder')} />
            </Field>
            {suggested.length > 0 && (
              <Suggested role="group" aria-label={t('sponsors.suggested')}>
                {suggested.map((name) => (
                  <button key={name} type="button" onClick={() => update({ sponsors: [...splitList(draft.sponsors), name].join(', ') })}>
                    {name}
                  </button>
                ))}
              </Suggested>
            )}
          </div>
          <Field label={t('record.player')}>
            <Input {...text('player')} maxLength={80} list="players" placeholder={t('record.playerPlaceholder')} />
          </Field>
          <Field label={t('record.number')}>
            <Input {...text('number')} maxLength={4} inputMode="numeric" />
          </Field>
          <Field label={t('record.edition')}>
            <Select value={draft.edition} onChange={(e) => update({ edition: e.target.value as ShirtInput['edition'] })}>
              <option value="">{t('record.unknown')}</option>
              {EDITIONS.map((v) => (
                <option key={v} value={v}>
                  {t(`edition.${v}`)}
                </option>
              ))}
            </Select>
          </Field>
          <Field label={t('shirtDetail.rarity')}>
            <Select value={draft.rarity} onChange={(e) => update({ rarity: e.target.value as ShirtInput['rarity'] })}>
              <option value="">{t('record.rarityAuto')}</option>
              {RARITIES.map((v) => (
                <option key={v} value={v}>
                  {t(`rarity.${v}`)}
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
          <Field label={t('record.grade')}>
            <Select value={draft.grade ?? ''} onChange={(e) => update({ grade: e.target.value ? Number(e.target.value) : null })}>
              <option value="">{t('record.unknown')}</option>
              {[10, 9, 8, 7, 6, 5, 4, 3, 2, 1].map((n) => (
                <option key={n} value={n}>
                  {t('record.gradeValue', { n })}
                </option>
              ))}
            </Select>
          </Field>
          <div className="wide">
            <Field label={t('shirtForm.condition')}>
              <Input {...text('condition')} maxLength={80} placeholder={t('shirtForm.conditionPlaceholder')} />
            </Field>
          </div>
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

      <RecordFields key={round} draft={draft} update={update} onBusyChange={trackUpload} />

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
