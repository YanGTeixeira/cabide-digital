import { useDeferredValue, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import styled from 'styled-components';
import type { ShirtSummary } from '@/types';
import { formatPrice, normalize } from '@/utils/format';
import { EDITIONS } from '@/utils/shirtHelpers';
import type { TKey } from '@/i18n/translations';
import { useT } from '@/contexts/LocaleContext';
import { useMyShirts } from '@/hooks/shirts';
import { Button, ButtonLink, EmptyState, ErrorState, Field, FilterBar, FilterButton, Input, Loading, PageHeader, Select } from '@/components/ui';
import { ShirtRail } from '@/components/ShirtRail';

const Tools = styled.div`
  display: grid;
  grid-template-columns: 1fr minmax(180px, 280px) auto;
  align-items: center;
  gap: 12px;
  margin-bottom: 28px;

  @media (max-width: 820px) {
    grid-template-columns: 1fr auto;
    > :first-child {
      grid-column: 1 / -1;
      min-width: 0;
    }
  }
`;

const More = styled.div`
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(150px, 1fr));
  align-items: end;
  gap: 14px;
  margin: -12px 0 28px;
  padding: 16px;
  border-radius: var(--radius-lg);
  background: var(--surface);

  > div {
    grid-column: 1 / -1;
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
  }
`;

const FILTERS = {
  todas: { key: 'status.all', test: () => true },
  favoritas: { key: 'collection.favorites', test: (s: ShirtSummary) => s.favorite },
  colecao: { key: 'status.colecao', test: (s: ShirtSummary) => s.status === 'colecao' },
  venda: { key: 'status.venda', test: (s: ShirtSummary) => s.status === 'venda' },
  troca: { key: 'status.troca', test: (s: ShirtSummary) => s.status === 'troca' },
} as const;
type Filter = keyof typeof FILTERS;

/** Filtros por valor: as opções saem das próprias camisas. */
const decade = (s: ShirtSummary) => (s.year ? String(Math.floor(s.year / 10) * 10) : '');
const FACETS: { param: string; label: TKey; of: (s: ShirtSummary) => string }[] = [
  { param: 'time', label: 'shirtDetail.team', of: (s) => s.team },
  { param: 'decada', label: 'filter.decade', of: decade },
  { param: 'tipo', label: 'shirtDetail.type', of: (s) => s.type },
  { param: 'tamanho', label: 'shirtDetail.size', of: (s) => s.size },
  { param: 'fornecedora', label: 'record.maker', of: (s) => s.maker },
  { param: 'jogador', label: 'record.player', of: (s) => s.player },
  { param: 'edicao', label: 'record.edition', of: (s) => s.edition },
];
const EXTRAS = [
  { param: 'autografadas', label: 'filter.signed', test: (s: ShirtSummary) => s.signers.length > 0 },
  { param: 'jogos', label: 'filter.withMatch', test: (s: ShirtSummary) => s.matchCount > 0 },
] as const;

// sem ano vai sempre pro fim, nas duas direções
const byYear = (direction: 1 | -1) => (a: ShirtSummary, b: ShirtSummary) =>
  a.year && b.year ? (a.year - b.year) * direction : (b.year ? 1 : 0) - (a.year ? 1 : 0);
const SORTS = {
  recentes: { key: 'sort.recent', compare: (a: ShirtSummary, b: ShirtSummary) => b.createdAt - a.createdAt },
  novas: { key: 'sort.yearDesc', compare: byYear(-1) },
  antigas: { key: 'sort.yearAsc', compare: byYear(1) },
  conservacao: { key: 'sort.grade', compare: (a: ShirtSummary, b: ShirtSummary) => (b.grade ?? 0) - (a.grade ?? 0) },
  nome: { key: 'sort.name', compare: (a: ShirtSummary, b: ShirtSummary) => a.name.localeCompare(b.name) },
} as const;
type Sort = keyof typeof SORTS;

const pick = <T extends string>(value: string | null, options: Record<T, unknown>, fallback: T) =>
  value && value in options ? (value as T) : fallback;

export function CollectionPage() {
  const { t, locale } = useT();
  const query = useMyShirts();
  // os filtros moram na URL: voltar de uma camisa mantém a busca
  const [params, setParams] = useSearchParams();
  const search = params.get('q') ?? '';
  const filter = pick<Filter>(params.get('filtro'), FILTERS, 'todas');
  const sort = pick<Sort>(params.get('ordem'), SORTS, 'recentes');

  function update(key: string, value: string, fallback = '') {
    setParams(
      (prev) => {
        if (value === fallback) prev.delete(key);
        else prev.set(key, value);
        return prev;
      },
      { replace: true, preventScrollReset: true }
    );
  }

  const deferredSearch = useDeferredValue(search);
  const visible = useMemo(() => {
    const words = normalize(deferredSearch).split(/\s+/).filter(Boolean);
    return (query.data ?? [])
      .filter((s) => {
        if (!FILTERS[filter].test(s)) return false;
        if (!FACETS.every((f) => !params.get(f.param) || f.of(s) === params.get(f.param))) return false;
        if (!EXTRAS.every((f) => !params.has(f.param) || f.test(s))) return false;
        const text = normalize([s.name, s.team, s.tags, s.details, s.year, s.maker, s.player, s.number, ...s.signers].join(' '));
        return words.every((w) => text.includes(w));
      })
      .sort(SORTS[sort].compare);
  }, [query.data, deferredSearch, filter, sort, params]);

  const facets = useMemo(
    () =>
      FACETS.map((f) => ({ ...f, options: [...new Set((query.data ?? []).map(f.of).filter(Boolean))].sort((a, b) => a.localeCompare(b, undefined, { numeric: true })) })).filter(
        (f) => f.options.length > 1
      ),
    [query.data]
  );
  const active = [...FACETS, ...EXTRAS].filter((f) => params.get(f.param)).length;
  const [more, setMore] = useState(active > 0);
  const valued = visible.filter((s) => s.worth !== null);
  const optionLabel = (param: string, value: string) => {
    if (param === 'tipo') return t(`type.${value}` as TKey);
    if (param === 'decada') return t('filter.decadeValue', { n: value });
    if (param === 'edicao') return t(`edition.${value as (typeof EDITIONS)[number]}`);
    return value;
  };

  if (query.isPending) return <Loading />;
  if (query.isError) return <ErrorState error={query.error} onRetry={query.refetch} />;

  const total = query.data.length;
  return (
    <>
      <PageHeader>
        <h1>{t('nav.collection')}</h1>
        {total > 0 && <p>{visible.length === 1 ? t('collection.countOne') : t('collection.count', { n: visible.length })}</p>}
        {valued.length > 0 && <p>{t('value.total', { total: formatPrice(valued.reduce((sum, s) => sum + s.worth!, 0), locale), n: valued.length })}</p>}
      </PageHeader>
      {total === 0 ? (
        <EmptyState
          action={
            <>
              <ButtonLink to="/camisas/nova" $variant="solid">
                {t('nav.addShirt')}
              </ButtonLink>
              <ButtonLink to="/comunidade">{t('collection.seeOthers')}</ButtonLink>
            </>
          }
        >
          {t('collection.empty')}
        </EmptyState>
      ) : (
        <>
          <Tools>
            <FilterBar>
              {(Object.keys(FILTERS) as Filter[]).map((f) => (
                <FilterButton key={f} aria-pressed={filter === f} onClick={() => update('filtro', f, 'todas')}>
                  {t(FILTERS[f].key)}
                </FilterButton>
              ))}
              <FilterButton aria-expanded={more} onClick={() => setMore(!more)}>
                {t('filter.more')}
                {active > 0 && ` (${active})`}
              </FilterButton>
            </FilterBar>
            <Input
              type="search"
              value={search}
              onChange={(e) => update('q', e.target.value)}
              placeholder={t('nav.search')}
              aria-label={t('nav.search')}
            />
            <Select value={sort} onChange={(e) => update('ordem', e.target.value, 'recentes')} aria-label={t('sort.label')} style={{ width: 'auto' }}>
              {(Object.keys(SORTS) as Sort[]).map((s) => (
                <option key={s} value={s}>
                  {t(SORTS[s].key)}
                </option>
              ))}
            </Select>
          </Tools>
          {more && (
            <More>
              {facets.map((f) => (
                <Field key={f.param} label={t(f.label)}>
                  <Select value={params.get(f.param) ?? ''} onChange={(e) => update(f.param, e.target.value)}>
                    <option value="">{t('filter.any')}</option>
                    {f.options.map((value) => (
                      <option key={value} value={value}>
                        {optionLabel(f.param, value)}
                      </option>
                    ))}
                  </Select>
                </Field>
              ))}
              <div>
                {EXTRAS.map((f) => (
                  <FilterButton key={f.param} aria-pressed={params.has(f.param)} onClick={() => update(f.param, params.has(f.param) ? '' : '1')}>
                    {t(f.label)}
                  </FilterButton>
                ))}
              </div>
            </More>
          )}
          {visible.length ? (
            <ShirtRail shirts={visible} />
          ) : (
            <EmptyState action={<Button onClick={() => setParams({}, { replace: true })}>{t('collection.clear')}</Button>}>
              {t('collection.notFound')}
            </EmptyState>
          )}
        </>
      )}
    </>
  );
}
