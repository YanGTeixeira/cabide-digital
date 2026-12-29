import { useDeferredValue, useState, type ReactNode } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import styled from 'styled-components';
import type { Autograph, Match, MatchLink, Privacy, ShirtInput } from '@/types';
import * as api from '@/utils/api';
import { MATCH_RELATIONS } from '@/utils/shirtHelpers';
import { useT } from '@/contexts/LocaleContext';
import { Button, Field, IconButton, Input, Panel, Select, Textarea } from '@/components/ui';
import { PlusIcon, TrashIcon } from '@/components/icons';
import { MatchForm } from '@/components/MatchForm';
import { MatchLine } from '@/components/MatchLine';
import { PartialDateInput } from '@/components/PartialDateInput';
import { PhotoInput } from '@/components/PhotoInput';

/** As partes opcionais do cadastro: assinaturas, jogos, procedência e valores. */
interface RecordFieldsProps {
  draft: ShirtInput;
  update: (patch: Partial<ShirtInput>) => void;
  onBusyChange: (delta: 1 | -1) => void;
}

const MAX_RECEIPTS = 5;

const Fold = styled(Panel).attrs({ as: 'details' })`
  summary {
    display: flex;
    align-items: baseline;
    gap: 10px;
    margin: -20px;
    padding: 20px;
    border-radius: var(--radius-lg);
    cursor: pointer;
    list-style: none;

    &::-webkit-details-marker {
      display: none;
    }
    &::after {
      content: '+';
      margin-left: auto;
      color: var(--ink-2);
      font-size: var(--text-xl);
      line-height: 1;
    }
    span {
      color: var(--ink-2);
      font-size: var(--text-sm);
    }
  }
  &[open] summary {
    margin-bottom: 0;
    &::after {
      content: '–';
    }
  }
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
const Entry = styled.div`
  display: grid;
  gap: 16px;
  padding-bottom: 20px;
  margin-bottom: 20px;
  border-bottom: 1px solid var(--line);
`;
const EntryHead = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
`;
const Photos = styled.div`
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(130px, 150px));
  gap: 12px;
`;
const Results = styled.ul`
  margin: 8px 0 0;
  padding: 0;
  list-style: none;

  button {
    width: 100%;
    padding: 10px 12px;
    border: 0;
    border-radius: var(--radius);
    background: none;
    text-align: left;
  }
  button:hover {
    background: var(--surface-2);
  }
`;
const Tip = styled.p`
  margin: 14px 0;
  color: var(--ink-2);
`;

function Section({ title, count, open, children }: { title: string; count?: number; open: boolean; children: ReactNode }) {
  const { t } = useT();
  const [initial] = useState(open); // quem abre e fecha depois é a pessoa
  return (
    <Fold {...{ open: initial }}>
      <summary>
        <h2>{title}</h2>
        <span>{count || t('record.optional')}</span>
      </summary>
      {children}
    </Fold>
  );
}

function PrivacySelect({ part, draft, update }: { part: keyof Privacy } & Omit<RecordFieldsProps, 'onBusyChange'>) {
  const { t } = useT();
  return (
    <Field label={t(`privacy.${part}`)}>
      <Select value={draft.privacy[part]} onChange={(e) => update({ privacy: { ...draft.privacy, [part]: e.target.value } })}>
        {(['private', 'friends', 'public'] as const).map((v) => (
          <option key={v} value={v}>
            {t(`visibility.${v}`)}
          </option>
        ))}
      </Select>
    </Field>
  );
}

// chave estável por item: remover o do meio não pode embaralhar o que está digitado nos outros
let nextKey = 0;
const makeKeys = (n: number) => Array.from({ length: n }, () => nextKey++);

function Autographs({ draft, update, onBusyChange }: RecordFieldsProps) {
  const { t } = useT();
  const list = draft.autographs;
  const [keys, setKeys] = useState(() => makeKeys(list.length));
  const change = (i: number, patch: Partial<Autograph>) => update({ autographs: list.map((a, j) => (j === i ? { ...a, ...patch } : a)) });
  return (
    <Section title={t('autographs.title')} count={list.length} open={list.length > 0}>
      {list.map((a, i) => (
        <Entry key={keys[i]}>
          <EntryHead>
            <h3>{a.signer || t('autographs.signer')}</h3>
            <IconButton
              type="button"
              aria-label={`${t('autographs.remove')}: ${a.signer || i + 1}`}
              onClick={() => {
                setKeys(keys.filter((_, j) => j !== i));
                update({ autographs: list.filter((_, j) => j !== i) });
              }}
            >
              <TrashIcon size={18} />
            </IconButton>
          </EntryHead>
          <Grid>
            <div className="wide">
              <Field label={`${t('autographs.signer')} *`}>
                <Input value={a.signer} maxLength={80} onChange={(e) => change(i, { signer: e.target.value })} />
              </Field>
            </div>
            <Field label={t('record.when')}>
              <PartialDateInput value={a.date} onChange={(date) => change(i, { date })} />
            </Field>
            <Field label={t('record.where')}>
              <Input value={a.place} maxLength={120} onChange={(e) => change(i, { place: e.target.value })} />
            </Field>
            <div className="wide">
              <Field label={t('record.notes')}>
                <Textarea value={a.notes} maxLength={1000} onChange={(e) => change(i, { notes: e.target.value })} />
              </Field>
            </div>
          </Grid>
          <Photos>
            {(['photo', 'certificate'] as const).map((key) => (
              <PhotoInput
                key={key}
                label={t(`autographs.${key}`)}
                hint={t('shirtForm.addPhoto')}
                value={a[key]}
                onUploaded={([image]) => change(i, { [key]: image.url })}
                onRemove={() => change(i, { [key]: null })}
                onBusyChange={onBusyChange}
              />
            ))}
          </Photos>
        </Entry>
      ))}
      <Button
        type="button"
        onClick={() => {
          setKeys([...keys, ...makeKeys(1)]);
          update({ autographs: [...list, { signer: '', date: '', place: '', notes: '', photo: null, certificate: null, spot: null, ink: null }] });
        }}
      >
        <PlusIcon size={18} />
        {t('autographs.add')}
      </Button>
      {list.length > 0 && (
        <Grid style={{ marginTop: 20 }}>
          <PrivacySelect part="certificates" draft={draft} update={update} />
        </Grid>
      )}
    </Section>
  );
}

function Matches({ draft, update }: Omit<RecordFieldsProps, 'onBusyChange'>) {
  const { t } = useT();
  const list = draft.matches;
  const [search, setSearch] = useState('');
  const [creating, setCreating] = useState(false);
  const term = useDeferredValue(search.trim());
  const results = useQuery({
    queryKey: ['matchSearch', term],
    queryFn: () => api.searchMatches(term),
    select: (d) => d.matches,
    enabled: term.length >= 2,
    placeholderData: keepPreviousData,
  });
  const change = (i: number, patch: Partial<MatchLink>) => update({ matches: list.map((m, j) => (j === i ? { ...m, ...patch } : m)) });
  function add(match: Match) {
    if (!list.some((m) => m.match.id === match.id)) update({ matches: [...list, { match, relation: 'related', notes: '' }] });
    setSearch('');
    setCreating(false);
  }
  return (
    <Section title={t('matches.title')} count={list.length} open={list.length > 0}>
      {list.map((link, i) => (
        <Entry key={link.match.id}>
          <EntryHead>
            <MatchLine match={link.match} />
            <IconButton type="button" aria-label={t('matches.remove')} onClick={() => update({ matches: list.filter((_, j) => j !== i) })}>
              <TrashIcon size={18} />
            </IconButton>
          </EntryHead>
          <Grid>
            <Field label={t('matches.relation')}>
              <Select value={link.relation} onChange={(e) => change(i, { relation: e.target.value as MatchLink['relation'] })}>
                {MATCH_RELATIONS.map((r) => (
                  <option key={r} value={r}>
                    {t(`relation.${r}`)}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label={t('record.notes')}>
              <Input value={link.notes} maxLength={1000} onChange={(e) => change(i, { notes: e.target.value })} />
            </Field>
          </Grid>
        </Entry>
      ))}
      {creating ? (
        <MatchForm onSaved={add} onCancel={() => setCreating(false)} />
      ) : (
        <>
          <Input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && e.preventDefault()}
            placeholder={t('matches.search')}
            aria-label={t('matches.search')}
          />
          {term.length >= 2 && results.data && (
            <Results>
              {results.data.map((m) => (
                <li key={m.id}>
                  <button type="button" onClick={() => add(m)}>
                    <MatchLine match={m} />
                  </button>
                </li>
              ))}
              {!results.data.length && <Tip>{t('matches.none')}</Tip>}
            </Results>
          )}
          <Tip>{t('matches.shared')}</Tip>
          <Button type="button" onClick={() => setCreating(true)}>
            <PlusIcon size={18} />
            {t('matches.new')}
          </Button>
        </>
      )}
    </Section>
  );
}

function ProvenanceAndValue({ draft, update, onBusyChange }: RecordFieldsProps) {
  const { t } = useT();
  const { provenance, receipts } = draft;
  const set = (patch: Partial<typeof provenance>) => update({ provenance: { ...provenance, ...patch } });
  const money = (key: 'paid' | 'worth') => (
    <Field label={t(`value.${key}`)}>
      <Input
        type="number"
        inputMode="decimal"
        min={0}
        step="0.01"
        value={draft[key] ?? ''}
        onChange={(e) => update({ [key]: e.target.value ? Number(e.target.value) : null })}
      />
    </Field>
  );
  return (
    <>
      <Section title={t('provenance.title')} open={Object.values(provenance).some(Boolean)}>
        <Grid>
          <Field label={t('provenance.from')}>
            <Input value={provenance.from} maxLength={120} placeholder={t('provenance.fromPlaceholder')} onChange={(e) => set({ from: e.target.value })} />
          </Field>
          <Field label={t('provenance.how')}>
            <Input value={provenance.how} maxLength={60} placeholder={t('provenance.howPlaceholder')} onChange={(e) => set({ how: e.target.value })} />
          </Field>
          <Field label={t('record.when')}>
            <PartialDateInput value={provenance.date} onChange={(date) => set({ date })} />
          </Field>
          <PrivacySelect part="provenance" draft={draft} update={update} />
          <div className="wide">
            <Field label={t('record.notes')}>
              <Textarea value={provenance.notes} maxLength={1000} onChange={(e) => set({ notes: e.target.value })} />
            </Field>
          </div>
        </Grid>
      </Section>
      <Section title={t('value.title')} open={draft.paid !== null || draft.worth !== null || receipts.length > 0}>
        <Grid>
          {money('paid')}
          {money('worth')}
          <PrivacySelect part="value" draft={draft} update={update} />
        </Grid>
        <Tip>{t('privacy.tip')}</Tip>
        <Photos>
          {receipts.map((url) => (
            <PhotoInput
              key={url}
              label={t('value.receipt')}
              hint={t('shirtForm.addPhoto')}
              value={url}
              onUploaded={([image]) => update({ receipts: receipts.map((u) => (u === url ? image.url : u)) })}
              onRemove={() => update({ receipts: receipts.filter((u) => u !== url) })}
              onBusyChange={onBusyChange}
            />
          ))}
          {receipts.length < MAX_RECEIPTS && (
            <PhotoInput
              label={t('value.addReceipt')}
              hint={`${receipts.length}/${MAX_RECEIPTS}`}
              value={null}
              onUploaded={([image]) => update({ receipts: [...receipts, image.url] })}
              onBusyChange={onBusyChange}
            />
          )}
        </Photos>
      </Section>
    </>
  );
}

export function RecordFields(props: RecordFieldsProps) {
  return (
    <>
      <Autographs {...props} />
      <Matches {...props} />
      <ProvenanceAndValue {...props} />
    </>
  );
}
