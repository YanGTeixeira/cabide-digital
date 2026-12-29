import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import styled from 'styled-components';
import * as api from '@/utils/api';
import { useT } from '@/contexts/LocaleContext';
import { ErrorState, Loading, PageHeader } from '@/components/ui';
import { Source } from '@/components/ClubStory';
import { idolYears } from '@/components/IdolShelf';
import { ShirtRail } from '@/components/ShirtRail';

const Section = styled.section`
  margin-top: 28px;

  h2 {
    margin-bottom: 20px;
  }
`;

const Idol = styled.section`
  max-width: 68ch;
  margin-bottom: 36px;
  line-height: 1.6;
  overflow-wrap: anywhere;

  img {
    max-width: min(100%, 320px);
    margin-bottom: 16px;
    border-radius: var(--radius-photo);
  }
  p {
    margin: 0 0 10px;
    white-space: pre-line;
  }
  small {
    color: var(--ink-2);
    font-size: var(--text-sm);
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
      {query.data.idols.map((h) => (
        <Idol key={h.id}>
          {h.photo && <img src={api.mediaUrl(h.photo)} alt="" />}
          <p>
            {t('player.idolOf')}{' '}
            <Link to={`/times/${h.slug}#idolos`}>
              <u>{h.team}</u>
            </Link>
            {idolYears(h) && `, ${idolYears(h)}`}
          </p>
          {h.text && <p>{h.text}</p>}
          <small>
            <Source item={h} />
          </small>
        </Idol>
      ))}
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
