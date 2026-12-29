import { useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import styled from 'styled-components';
import * as api from '@/utils/api';
import { useT } from '@/contexts/LocaleContext';
import { ErrorState, Loading, PageHeader } from '@/components/ui';
import { ShirtRail } from '@/components/ShirtRail';

const Section = styled.section`
  margin-top: 28px;

  h2 {
    margin-bottom: 20px;
  }
`;

export function PlayerPage() {
  const { slug } = useParams();
  const { t } = useT();
  const query = useQuery({ queryKey: ['player', slug], queryFn: () => api.fetchPlayer(slug!) });
  if (query.isPending) return <Loading />;
  if (query.isError) return <ErrorState error={query.error} onRetry={query.refetch} />;
  return (
    <>
      <PageHeader>
        <h1>{query.data.name}</h1>
      </PageHeader>
      {(['worn', 'signed'] as const).map(
        (key) =>
          query.data[key].length > 0 && (
            <Section key={key}>
              <h2>{t(`player.${key}`)}</h2>
              <ShirtRail shirts={query.data[key]} />
            </Section>
          )
      )}
    </>
  );
}
