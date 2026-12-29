import styled from 'styled-components';
import { useT } from '@/contexts/LocaleContext';
import { useDeals } from '@/hooks/deals';
import { useTitle } from '@/hooks/useTitle';
import { ButtonLink, EmptyState, ErrorState, Loading } from '@/components/ui';
import { DealLine, DealList } from '@/components/DealLine';
import { TalkTabs } from '@/components/TalkTabs';

const Column = styled.div`
  display: grid;
  gap: 28px;
  max-width: 820px;

  h2 {
    margin-bottom: 10px;
  }
`;

export function DealsPage() {
  const { t } = useT();
  const query = useDeals();
  useTitle(t('deal.title'));
  const deals = query.data ?? [];
  const running = (s: string) => ['open', 'accepted', 'problem'].includes(s);
  const groups = [
    { title: t('deal.group.waiting'), list: deals.filter((d) => d.waiting) },
    { title: t('deal.group.running'), list: deals.filter((d) => !d.waiting && running(d.status)) },
    { title: t('deal.group.ended'), list: deals.filter((d) => !running(d.status)) },
  ];
  return (
    <>
      <h1 className="sr-only">{t('deal.title')}</h1>
      <TalkTabs />
      {query.isPending && <Loading />}
      {query.isError && !query.data && <ErrorState error={query.error} onRetry={query.refetch} />}
      {query.data?.length === 0 && <EmptyState action={<ButtonLink to="/comunidade?filtro=troca">{t('deal.browse')}</ButtonLink>}>{t('deal.empty')}</EmptyState>}
      <Column>
        {groups.map(
          ({ title, list }) =>
            list.length > 0 && (
              <section key={title}>
                <h2>{title}</h2>
                <DealList>
                  {list.map((d) => (
                    <DealLine key={d.id} deal={d} />
                  ))}
                </DealList>
              </section>
            )
        )}
      </Column>
    </>
  );
}
