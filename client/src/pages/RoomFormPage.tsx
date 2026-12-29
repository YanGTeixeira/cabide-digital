import { useMemo, useRef, useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import styled from 'styled-components';
import type { Room, RoomInput, ShirtSummary, Visibility, Wall } from '@/types';
import { mediaUrl } from '@/utils/api';
import { normalize } from '@/utils/format';
import { MAX_ROOM, oldestFirst, suggestRooms, WALLS } from '@/utils/rooms';
import { useErrorText, useFeedback } from '@/contexts/FeedbackContext';
import { useT } from '@/contexts/LocaleContext';
import { useMyShirts } from '@/hooks/shirts';
import { useDeleteRoom, useRoom, useSaveRoom } from '@/hooks/rooms';
import { useLeaveGuard } from '@/hooks/useLeaveGuard';
import { Button, ButtonLink, EmptyState, ErrorState, Field, FilterButton, IconButton, Input, Loading, PageHeader, Panel, Select, Textarea } from '@/components/ui';
import { ArrowLeftIcon, CheckIcon, CloseIcon } from '@/components/icons';

const Form = styled.form`
  display: grid;
  gap: 20px;
  max-width: 860px;
  margin: 0 auto;

  [role='alert'] {
    color: var(--danger);
    font-weight: 600;
  }
`;
const Fields = styled(Panel)`
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 16px;

  > h2 {
    margin: 0;
  }
`;
const Row = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;

  h2 {
    margin-right: auto;
  }
`;
const Hint = styled.p`
  color: var(--ink-2);
`;
const Walls = styled.fieldset`
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  margin: 0;
  padding: 0;
  border: 0;

  legend {
    margin-bottom: 6px;
    padding: 0;
    font-weight: 600;
  }
  label {
    display: grid;
    justify-items: center;
    gap: 4px;
    font-size: var(--text-sm);
    cursor: pointer;
  }
  span {
    width: 76px;
    height: 46px;
    border: 1px solid var(--line);
    border-bottom: 8px solid #6d4c33;
    border-radius: var(--radius-photo);
  }
  input {
    position: absolute;
    opacity: 0;
  }
  input:checked + span {
    outline: 3px solid var(--accent-text);
    outline-offset: 2px;
  }
  input:focus-visible + span {
    outline: 3px dashed var(--accent-text);
    outline-offset: 2px;
  }
`;
const Hung = styled.ol`
  display: grid;
  gap: 12px;
  margin: 0;
  padding: 0;
  list-style: none;

  li {
    display: grid;
    grid-template-columns: 58px minmax(0, 1fr) auto;
    align-items: start;
    gap: 6px 14px;
  }
  img,
  li > span {
    width: 58px;
    height: 72px;
    object-fit: cover;
    border-radius: var(--radius-photo);
  }
  textarea {
    min-height: 44px;
    height: 44px;
    margin-top: 4px;
    field-sizing: content;
  }
  @media (max-width: 560px) {
    li {
      grid-template-columns: 44px minmax(0, 1fr);
    }
    li > div:last-child {
      grid-column: 2;
    }
    img,
    li > span {
      width: 44px;
      height: 55px;
    }
  }
`;
const Picker = styled.div`
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(104px, 1fr));
  gap: 12px;
  max-height: 460px;
  padding: 4px;
  overflow-y: auto;

  button {
    position: relative;
    display: block;
    padding: 0;
    border: 0;
    background: none;
    font-size: var(--text-sm);
    line-height: 1.3;
    text-align: left;
  }
  button > span {
    display: block;
    height: 126px;
    margin-bottom: 6px;
    overflow: hidden;
    border-radius: var(--radius-photo);
  }
  button[aria-pressed='true'] > span {
    outline: 3px solid var(--accent-text);
  }
  img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }
  svg {
    position: absolute;
    top: 6px;
    right: 6px;
    padding: 4px;
    border-radius: 50%;
    background: var(--accent);
    color: var(--on-accent);
  }
`;

const EMPTY: RoomInput = { name: '', text: '', wall: 'white', visibility: 'public', items: [] };

function RoomForm({ room, shirts }: { room?: Room; shirts: ShirtSummary[] }) {
  const { t } = useT();
  const { notify, confirm } = useFeedback();
  const errorText = useErrorText();
  const navigate = useNavigate();
  const save = useSaveRoom(room?.id);
  const remove = useDeleteRoom();
  const [draft, setDraft] = useState<RoomInput>(
    room ? { name: room.name, text: room.text, wall: room.wall, visibility: room.visibility, items: room.items.map((i) => ({ shirt: i.shirt.id, text: i.text })) } : EMPTY
  );
  const [dirty, setDirty] = useState(false);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const leaving = useRef(false);
  useLeaveGuard(dirty, leaving);

  const byId = useMemo(() => new Map(shirts.map((s) => [s.id, s])), [shirts]);
  const suggestions = useMemo(() => suggestRooms(shirts, t), [shirts, t]);
  const words = normalize(search).split(/\s+/).filter(Boolean);
  const found = shirts.filter((s) => {
    const text = normalize([s.name, s.team, s.year, s.tags, s.maker, s.player, s.number, ...s.signers].join(' '));
    return words.every((w) => text.includes(w));
  });
  const { items } = draft;
  const chosen = new Set(items.map((i) => i.shirt));
  const reserved = items.filter((i) => {
    const s = byId.get(i.shirt);
    return s && (s.visibility === 'private' ? draft.visibility !== 'private' : s.visibility === 'friends' && draft.visibility === 'public');
  }).length;

  const update = (patch: Partial<RoomInput>) => {
    setDraft((d) => ({ ...d, ...patch }));
    setDirty(true);
  };
  const toggle = (id: string) => update({ items: chosen.has(id) ? items.filter((i) => i.shirt !== id) : [...items, { shirt: id, text: '' }] });
  function move(from: number, by: number) {
    const list = [...items];
    [list[from], list[from + by]] = [list[from + by], list[from]];
    update({ items: list });
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!draft.name.trim()) return setError(t('rooms.needName'));
    if (items.length > MAX_ROOM) return setError(t('rooms.tooMany', { n: MAX_ROOM }));
    setError('');
    try {
      const { id } = await save.mutateAsync(draft);
      leaving.current = true;
      notify(t('rooms.saved'));
      navigate(`/salas/${id}`, { replace: true });
    } catch (err) {
      setError(errorText(err)); // o rascunho continua na tela
    }
  }
  async function takeDown() {
    if (!room || !(await confirm({ message: t('rooms.confirmDelete'), confirmLabel: t('rooms.delete') }))) return;
    remove.mutate(room.id, {
      onSuccess: () => {
        leaving.current = true;
        navigate('/perfil', { replace: true });
      },
    });
  }

  return (
    <Form onSubmit={submit} noValidate>
      <PageHeader style={{ margin: 0 }}>
        <h1>{t(room ? 'rooms.edit' : 'rooms.create')}</h1>
      </PageHeader>
      {!room && suggestions.length > 0 && (
        <Fields>
          <h2>{t('rooms.suggestions')}</h2>
          <Row>
            {suggestions.map((s) => (
              <Button key={s.name} type="button" onClick={() => update({ name: s.name, items: s.shirts.map((x) => ({ shirt: x.id, text: items.find((i) => i.shirt === x.id)?.text ?? '' })) })}>
                {s.name} ({s.shirts.length})
              </Button>
            ))}
          </Row>
        </Fields>
      )}
      <Fields>
        <Field label={t('rooms.name')}>
          <Input value={draft.name} maxLength={80} placeholder={t('rooms.namePlaceholder')} onChange={(e) => update({ name: e.target.value })} />
        </Field>
        <Field label={t('rooms.text')}>
          <Textarea value={draft.text} maxLength={1500} placeholder={t('rooms.textPlaceholder')} onChange={(e) => update({ text: e.target.value })} />
        </Field>
        <Walls>
          <legend>{t('rooms.wall')}</legend>
          {(Object.keys(WALLS) as Wall[]).map((w) => (
            <label key={w}>
              <input type="radio" name="wall" checked={draft.wall === w} onChange={() => update({ wall: w })} />
              <span style={{ background: WALLS[w].color }} />
              {t(`wall.${w}`)}
            </label>
          ))}
        </Walls>
        <Field label={t('visibility.label')}>
          <Select value={draft.visibility} onChange={(e) => update({ visibility: e.target.value as Visibility })}>
            {(['public', 'friends', 'private'] as const).map((v) => (
              <option key={v} value={v}>
                {t(`visibility.${v}`)}
              </option>
            ))}
          </Select>
        </Field>
        {reserved > 0 && <Hint>{t(reserved === 1 ? 'rooms.reservedOne' : 'rooms.reserved', { n: reserved })}</Hint>}
      </Fields>
      {items.length > 0 && (
        <Fields>
          <Row>
            <h2>
              {t('rooms.onWall')} ({items.length})
            </h2>
            {items.length > 1 && (
              <FilterButton type="button" onClick={() => update({ items: [...items].sort((a, b) => oldestFirst(byId.get(a.shirt)!, byId.get(b.shirt)!)) })}>
                {t('rooms.sortByYear')}
              </FilterButton>
            )}
          </Row>
          <Hung>
            {items.map((item, i) => {
              const s = byId.get(item.shirt);
              if (!s) return null;
              return (
                <li key={item.shirt}>
                  {s.thumb ? <img src={mediaUrl(s.thumb)} alt="" loading="lazy" /> : <span style={{ background: s.color ?? undefined }} />}
                  <div>
                    <b>{s.name}</b>
                    <Textarea
                      value={item.text}
                      maxLength={600}
                      aria-label={t('rooms.plaqueOf', { name: s.name })}
                      placeholder={t('rooms.plaque')}
                      onChange={(e) => update({ items: items.map((x, j) => (j === i ? { ...x, text: e.target.value } : x)) })}
                    />
                  </div>
                  <div>
                    <IconButton type="button" disabled={!i} aria-label={t('rooms.before', { name: s.name })} onClick={() => move(i, -1)} style={{ transform: 'rotate(90deg)' }}>
                      <ArrowLeftIcon size={18} />
                    </IconButton>
                    <IconButton type="button" disabled={i === items.length - 1} aria-label={t('rooms.after', { name: s.name })} onClick={() => move(i, 1)} style={{ transform: 'rotate(-90deg)' }}>
                      <ArrowLeftIcon size={18} />
                    </IconButton>
                    <IconButton type="button" aria-label={t('rooms.takeOff', { name: s.name })} onClick={() => toggle(s.id)}>
                      <CloseIcon size={18} />
                    </IconButton>
                  </div>
                </li>
              );
            })}
          </Hung>
        </Fields>
      )}
      <Fields>
        <h2>{t('rooms.choose')}</h2>
        <Input type="search" value={search} placeholder={t('nav.search')} aria-label={t('nav.search')} onChange={(e) => setSearch(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && e.preventDefault()} />
        <Picker>
          {found.map((s) => (
            <button key={s.id} type="button" aria-pressed={chosen.has(s.id)} onClick={() => toggle(s.id)}>
              <span style={{ background: s.color ?? 'var(--surface-2)' }}>{s.thumb && <img src={mediaUrl(s.thumb)} alt="" loading="lazy" />}</span>
              {chosen.has(s.id) && <CheckIcon size={24} />}
              {s.name}
            </button>
          ))}
        </Picker>
        {!found.length && <Hint>{t('collection.notFound')}</Hint>}
      </Fields>
      {error && <p role="alert">{error}</p>}
      <Row>
        <Button $variant="solid" disabled={save.isPending}>
          {t('common.save')}
        </Button>
        <ButtonLink to={room ? `/salas/${room.id}` : '/perfil'} $variant="quiet">
          {t('common.cancel')}
        </ButtonLink>
        {room && (
          <Button type="button" $variant="danger" disabled={remove.isPending} onClick={takeDown} style={{ marginLeft: 'auto' }}>
            {t('rooms.delete')}
          </Button>
        )}
      </Row>
    </Form>
  );
}

export function RoomFormPage() {
  const { id } = useParams();
  const { t } = useT();
  const shirts = useMyShirts();
  const room = useRoom(id);
  if (shirts.isError) return <ErrorState error={shirts.error} onRetry={shirts.refetch} />;
  if (id && room.isError) return <ErrorState error={room.error} onRetry={room.refetch} />;
  if (!shirts.data || (id && !room.data)) return <Loading />;
  if (id && !room.data!.room.isMine) return <EmptyState>{t('error.not_found')}</EmptyState>;
  if (!shirts.data.length)
    return (
      <EmptyState
        action={
          <ButtonLink to="/camisas/nova" $variant="solid">
            {t('nav.addShirt')}
          </ButtonLink>
        }
      >
        {t('collection.empty')}
      </EmptyState>
    );
  return <RoomForm room={room.data?.room} shirts={shirts.data} />;
}
