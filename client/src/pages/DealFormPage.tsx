import { useMemo, useState, type FormEvent } from 'react';
import { Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import styled from 'styled-components';
import type { Deal, DealItem, OfferInput, ShirtSummary } from '@/types';
import * as api from '@/utils/api';
import { formatPrice, normalize } from '@/utils/format';
import { useFeedback } from '@/contexts/FeedbackContext';
import { useT } from '@/contexts/LocaleContext';
import { useDeal, useDealMutation } from '@/hooks/deals';
import { useMyShirts } from '@/hooks/shirts';
import { useTitle } from '@/hooks/useTitle';
import { Button, ErrorState, Field, Input, Loading, Select, Textarea } from '@/components/ui';
import { ShirtIcon } from '@/components/icons';
import { Table, Tray } from '@/components/Tray';

const Form = styled.form`
  display: grid;
  gap: 24px;

  > p {
    color: var(--ink-2);
  }
  .money {
    display: grid;
    grid-template-columns: minmax(0, 260px) minmax(0, 200px);
    gap: 16px;
    @media (max-width: 560px) {
      grid-template-columns: minmax(0, 1fr);
    }
  }
  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
  }
`;
const Shelf = styled.div`
  display: grid;
  gap: 10px;
  padding-top: 14px;
  border-top: 1px solid var(--line);

  > div {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(84px, 1fr));
    gap: 10px;
    max-height: 330px;
    padding: 3px;
    overflow-y: auto;
  }
  button {
    display: block;
    padding: 0;
    border: 0;
    background: none;
    font-size: 0.75rem;
    line-height: 1.3;
    text-align: left;
    overflow-wrap: anywhere;
  }
  button span {
    display: grid;
    place-items: center;
    aspect-ratio: 4 / 5;
    margin-bottom: 4px;
    overflow: hidden;
    border-radius: 4px;
    outline: 3px solid transparent;
    background: var(--surface-2);
    color: var(--steel);
  }
  button[aria-pressed='true'] span {
    outline-color: var(--accent-text);
  }
  img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }
  em {
    display: block;
    color: var(--sale);
    font-style: normal;
    font-weight: 650;
  }
  p {
    color: var(--ink-2);
    font-size: var(--text-sm);
  }
`;

type Choice = DealItem & { price?: number | null };
const toChoice = (s: ShirtSummary): Choice => ({ id: s.id, name: s.name, team: s.team, year: s.year, size: s.size, thumb: s.thumb, price: s.status === 'venda' ? s.price : null });

function Picker({ choices, chosen, onToggle, empty }: { choices: Choice[]; chosen: string[]; onToggle: (id: string) => void; empty: string }) {
  const { t, locale } = useT();
  const [search, setSearch] = useState('');
  const words = normalize(search).split(/\s+/).filter(Boolean);
  const shown = choices.filter((c) => words.every((w) => normalize(`${c.name} ${c.team} ${c.year ?? ''}`).includes(w)));
  if (!choices.length)
    return (
      <Shelf>
        <p>{empty}</p>
      </Shelf>
    );
  return (
    <Shelf>
      {choices.length > 8 && <Input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder={t('deal.search')} aria-label={t('deal.search')} />}
      <div>
        {shown.map((c) => (
          <button type="button" key={c.id} aria-pressed={chosen.includes(c.id)} onClick={() => onToggle(c.id)}>
            <span>{c.thumb ? <img src={api.mediaUrl(c.thumb)} alt="" loading="lazy" /> : <ShirtIcon size={34} />}</span>
            {c.name}
            {c.price != null && <em>{formatPrice(c.price, locale)}</em>}
          </button>
        ))}
      </div>
    </Shelf>
  );
}

const MAX = 10;
function OfferForm({ person, before, mine, theirs }: { person: { id: string; name: string }; before?: Deal; mine: Choice[]; theirs: Choice[] }) {
  const { t } = useT();
  const { notify } = useFeedback();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const start = (key: string, list: Choice[]) => list.filter((c) => c.id === params.get(key)).map((c) => c.id);
  const [give, setGive] = useState(() => before?.offer.give.map((i) => i.id) ?? start('minha', mine));
  const [get, setGet] = useState(() => before?.offer.get.map((i) => i.id) ?? start('camisa', theirs));
  // camisa à venda já chega com o preço pedido
  const asked = before ? 0 : (theirs.find((c) => c.id === get[0])?.price ?? 0);
  const [cashFrom, setCashFrom] = useState<'' | 'me' | 'them'>(before?.offer.cashFrom ?? (asked ? 'me' : ''));
  const [cash, setCash] = useState(before?.offer.cash ? String(before.offer.cash) : asked ? String(asked) : '');
  const [note, setNote] = useState('');
  const send = useDealMutation((input: OfferInput) => (before ? api.dealStep(before.id, 'counter', input) : api.createDeal(person.id, input)));

  const toggle = (set: typeof setGive) => (id: string) => set((list) => (list.includes(id) ? list.filter((x) => x !== id) : list.length < MAX ? [...list, id] : list));
  const pick = (list: Choice[], ids: string[]) => ids.flatMap((id) => list.filter((c) => c.id === id));
  const value = cashFrom ? Number(cash.replace(',', '.')) || 0 : 0;
  const ready = (give.length > 0 || (value > 0 && cashFrom === 'me')) && (get.length > 0 || (value > 0 && cashFrom === 'them')) && give.length + get.length > 0;

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!ready || send.isPending) return;
    send.mutate(
      { give, get, cash: value, cashFrom: cashFrom || 'me', note: note.trim() },
      {
        onSuccess: ({ deal }) => {
          notify(t('deal.offerSent'));
          navigate(`/negociacoes/${deal.id}`, { replace: !!before });
        },
      }
    );
  }
  return (
    <Form onSubmit={handleSubmit}>
      <h1>{t(before ? 'deal.counterTitle' : 'deal.newTitle', { name: person.name })}</h1>
      <Table>
        <Tray title={t('deal.youGive')} items={pick(mine, give)} cash={cashFrom === 'me' ? value : 0} onRemove={toggle(setGive)}>
          <Picker choices={mine} chosen={give} onToggle={toggle(setGive)} empty={t('deal.noneMine')} />
        </Tray>
        <Tray title={t('deal.youGet')} items={pick(theirs, get)} cash={cashFrom === 'them' ? value : 0} onRemove={toggle(setGet)}>
          <Picker choices={theirs} chosen={get} onToggle={toggle(setGet)} empty={t('deal.noneTheirs', { name: person.name })} />
        </Tray>
      </Table>
      <div className="money">
        <Field label={t('deal.money')}>
          <Select value={cashFrom} onChange={(e) => setCashFrom(e.target.value as typeof cashFrom)}>
            <option value="">{t('deal.noMoney')}</option>
            <option value="me">{t('deal.iPay')}</option>
            <option value="them">{t('deal.iReceive')}</option>
          </Select>
        </Field>
        {cashFrom && (
          <Field label={t('deal.amount')}>
            <Input type="number" inputMode="decimal" min="0.01" max="1000000" step="0.01" required value={cash} onChange={(e) => setCash(e.target.value)} />
          </Field>
        )}
      </div>
      <Field label={t('deal.note')}>
        <Textarea rows={3} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} />
      </Field>
      <div className="actions">
        <Button $variant="solid" disabled={!ready || send.isPending}>
          {t(before ? 'deal.sendCounter' : 'deal.send')}
        </Button>
        <Button type="button" onClick={() => navigate(-1)}>
          {t('common.cancel')}
        </Button>
      </div>
      {!ready && <p>{t('deal.needBoth')}</p>}
    </Form>
  );
}

/** Proposta nova (`/negociar/:userId`) ou contraproposta (`/negociacoes/:id/contraproposta`). */
export function DealFormPage() {
  const { userId, id } = useParams();
  const { t } = useT();
  const deal = useDeal(id);
  const them = userId ?? deal.data?.with.id;
  const person = useQuery({ queryKey: ['user', them], queryFn: () => api.fetchUser(them!), select: (d) => d.user, enabled: !!them });
  const mine = useMyShirts();
  const theirs = useQuery({ queryKey: ['userShirts', them], queryFn: () => api.fetchUserShirts(them!), select: (d) => d.shirts, enabled: !!them });
  useTitle(t(id ? 'deal.sendCounter' : 'deal.make'));
  const lists = useMemo(() => {
    const add = (list: Choice[], extra: DealItem[] = []) => [...extra.filter((e) => !list.some((c) => c.id === e.id)), ...list];
    return {
      // primeiro o que a pessoa já marcou como disponível
      mine: add([...(mine.data ?? [])].filter((s) => !s.reserved).sort((a, b) => +(a.status === 'colecao') - +(b.status === 'colecao')).map(toChoice), deal.data?.offer.give),
      theirs: add((theirs.data ?? []).filter((s) => s.status !== 'colecao' && !s.reserved).map(toChoice), deal.data?.offer.get),
    };
  }, [mine.data, theirs.data, deal.data]);

  const failed = [deal, person, mine, theirs].find((q) => q.isError);
  if (failed) return <ErrorState error={failed.error} onRetry={failed.refetch} />;
  if (!person.data || !mine.data || !theirs.data || (id && !deal.data)) return <Loading />;
  if (deal.data && !deal.data.steps.answer) return <Navigate to={`/negociacoes/${id}`} replace />;
  return <OfferForm person={person.data} before={deal.data} {...lists} />;
}
