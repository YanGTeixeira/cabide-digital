import styled from 'styled-components';
import type { Match } from '@/types';
import { formatPartialDate } from '@/utils/format';
import { useT } from '@/contexts/LocaleContext';

const Wrap = styled.span`
  display: grid;

  b {
    font-weight: 650;
    font-variant-numeric: tabular-nums;
  }
  small {
    color: var(--ink-2);
    font-size: var(--text-sm);
    font-weight: 400;
  }
`;

export const matchTitle = (m: Match) => (m.homeScore === null ? `${m.home} x ${m.away}` : `${m.home} ${m.homeScore} x ${m.awayScore} ${m.away}`);

/** Placar e, embaixo, quando e onde. */
export function MatchLine({ match }: { match: Match }) {
  const { locale } = useT();
  return (
    <Wrap>
      <b>{matchTitle(match)}</b>
      <small>{[formatPartialDate(match.date, locale), match.competition, match.stadium].filter(Boolean).join(', ')}</small>
    </Wrap>
  );
}
