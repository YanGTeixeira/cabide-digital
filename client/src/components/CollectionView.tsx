import { useMemo } from 'react';
import styled from 'styled-components';
import type { Shirt, SortMode, StatusFilter } from '@/types';
import { ShirtCard } from '@/components/ShirtCard';
import { Chip } from '@/components/ui';
import { ShirtIcon } from '@/components/icons';
import { useT } from '@/contexts/LocaleContext';

const FilterRow = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
  overflow-x: auto;
  margin-bottom: 18px;
  scrollbar-width: none;
  &::-webkit-scrollbar {
    display: none;
  }
`;

const SortSelect = styled.select`
  flex-shrink: 0;
  background: var(--surface-1);
  border: 1px solid var(--border-hairline);
  color: var(--text-secondary);
  font-size: 12.5px;
  padding: 7px 10px;
  border-radius: 8px;
  outline: none;
  margin-left: auto;
`;

const Grid = styled.div`
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(168px, 1fr));
  gap: 16px;
`;

const EmptyState = styled.div`
  grid-column: 1 / -1;
  text-align: center;
  padding: 80px 20px;
  color: var(--text-secondary);

  svg {
    color: var(--text-tertiary);
    margin: 0 auto 14px;
  }

  .big {
    font-weight: 700;
    font-size: 18px;
    color: var(--text-primary);
    display: block;
    margin-bottom: 6px;
  }
`;

const STATUS_OPTIONS: { value: StatusFilter; key: string }[] = [
  { value: 'todas', key: 'status.all' },
  { value: 'colecao', key: 'status.colecao' },
  { value: 'venda', key: 'status.venda' },
  { value: 'troca', key: 'status.troca' },
];

interface CollectionViewProps {
  shirts: Shirt[];
  search: string;
  statusFilter: StatusFilter;
  onStatusFilterChange: (v: StatusFilter) => void;
  sort: SortMode;
  onSortChange: (v: SortMode) => void;
  onOpenShirt: (id: string) => void;
  onToggleFavorite: (id: string) => void;
}

export function CollectionView({
  shirts,
  search,
  statusFilter,
  onStatusFilterChange,
  sort,
  onSortChange,
  onOpenShirt,
  onToggleFavorite,
}: CollectionViewProps) {
  const { t } = useT();
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    let list = shirts.filter((s) => {
      if (statusFilter !== 'todas' && s.status !== statusFilter) return false;
      if (!q) return true;
      const hay = [s.name, s.team, s.tags, s.details, s.year].join(' ').toLowerCase();
      return hay.includes(q);
    });
    list = list.slice();
    if (sort === 'year-desc') list.sort((a, b) => (b.year || 0) - (a.year || 0));
    else if (sort === 'year-asc') list.sort((a, b) => (a.year || 0) - (b.year || 0));
    else if (sort === 'name') list.sort((a, b) => a.name.localeCompare(b.name));
    else list.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    return list;
  }, [shirts, search, statusFilter, sort]);

  return (
    <>
      <FilterRow>
        {STATUS_OPTIONS.map((opt) => (
          <Chip key={opt.value} $active={statusFilter === opt.value} onClick={() => onStatusFilterChange(opt.value)}>
            {t(opt.key)}
          </Chip>
        ))}
        <SortSelect value={sort} onChange={(e) => onSortChange(e.target.value as SortMode)}>
          <option value="recent">{t('sort.recent')}</option>
          <option value="year-desc">{t('sort.yearDesc')}</option>
          <option value="year-asc">{t('sort.yearAsc')}</option>
          <option value="name">{t('sort.name')}</option>
        </SortSelect>
      </FilterRow>

      <Grid>
        {shirts.length === 0 && (
          <EmptyState>
            <ShirtIcon size={40} />
            <span className="big">{t('collection.emptyTitle')}</span>
            {t('collection.emptySubtitle')}
          </EmptyState>
        )}
        {shirts.length > 0 && filtered.length === 0 && (
          <EmptyState>
            <span className="big">{t('collection.notFoundTitle')}</span>
            {t('collection.notFoundSubtitle')}
          </EmptyState>
        )}
        {filtered.map((s) => (
          <ShirtCard key={s.id} shirt={s} onOpen={onOpenShirt} onToggleFavorite={onToggleFavorite} />
        ))}
      </Grid>
    </>
  );
}
