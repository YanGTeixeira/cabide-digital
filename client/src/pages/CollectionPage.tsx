import { useDeferredValue, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import styled from 'styled-components';
import type { ShirtSummary } from '@/types';
import { normalize } from '@/utils/format';
import { useT } from '@/contexts/LocaleContext';
import { useMyShirts } from '@/hooks/shirts';
import { Button, ButtonLink, EmptyState, ErrorState, FilterBar, FilterButton, Input, Loading, PageHeader, Select } from '@/components/ui';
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

const FILTERS = {
  todas: { key: 'status.all', test: () => true },
  favoritas: { key: 'collection.favorites', test: (s: ShirtSummary) => s.favorite },
  colecao: { key: 'status.colecao', test: (s: ShirtSummary) => s.status === 'colecao' },
  venda: { key: 'status.venda', test: (s: ShirtSummary) => s.status === 'venda' },
  troca: { key: 'status.troca', test: (s: ShirtSummary) => s.status === 'troca' },
} as const;
type Filter = keyof typeof FILTERS;

// sem ano vai sempre pro fim, nas duas direções
const byYear = (direction: 1 | -1) => (a: ShirtSummary, b: ShirtSummary) =>
  a.year && b.year ? (a.year - b.year) * direction : (b.year ? 1 : 0) - (a.year ? 1 : 0);
const SORTS = {
  recentes: { key: 'sort.recent', compare: (a: ShirtSummary, b: ShirtSummary) => b.createdAt - a.createdAt },
  novas: { key: 'sort.yearDesc', compare: byYear(-1) },
  antigas: { key: 'sort.yearAsc', compare: byYear(1) },
  nome: { key: 'sort.name', compare: (a: ShirtSummary, b: ShirtSummary) => a.name.localeCompare(b.name) },
} as const;
type Sort = keyof typeof SORTS;

const pick = <T extends string>(value: string | null, options: Record<T, unknown>, fallback: T) =>
  value && value in options ? (value as T) : fallback;

export function CollectionPage() {
  const { t } = useT();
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
        const text = normalize([s.name, s.team, s.tags, s.details, s.year].join(' '));
        return words.every((w) => text.includes(w));
      })
      .sort(SORTS[sort].compare);
  }, [query.data, deferredSearch, filter, sort]);

  if (query.isPending) return <Loading />;
  if (query.isError) return <ErrorState error={query.error} onRetry={query.refetch} />;

  const total = query.data.length;
  return (
    <>
      <PageHeader>
        <h1>{t('nav.collection')}</h1>
        {total > 0 && <p>{visible.length === 1 ? t('collection.countOne') : t('collection.count', { n: visible.length })}</p>}
      </PageHeader>
      {total === 0 ? (
        <EmptyState
          action={
            <ButtonLink to="/camisas/nova" $variant="solid">
              {t('nav.addShirt')}
            </ButtonLink>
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
