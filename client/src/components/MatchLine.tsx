import styled from 'styled-components';
import type { Match } from '@/types';
import { formatPartialDate } from '@/utils/format';
import { MatchNames } from '@/components/Linked';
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

/** Placar e, embaixo, quando e onde. Com `linked`, o time da página, o placar e os outros times são links; sem, a linha toda é de quem a usa. */
export function MatchLine({ match, linked }: { match: Match; linked?: string }) {
  const { locale } = useT();
  return (
    <Wrap>
      <b>{linked ? <MatchNames match={match} self={linked} /> : matchTitle(match)}</b>
      <small>{[formatPartialDate(match.date, locale), match.competition, match.stadium].filter(Boolean).join(', ')}</small>
    </Wrap>
  );
}
