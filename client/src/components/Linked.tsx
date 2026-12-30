import { Fragment, useMemo } from 'react';
import { Link } from 'react-router-dom';
import styled from 'styled-components';
import type { Match, Mention } from '@/types';
import { slug } from '@/utils/format';
import { useT } from '@/contexts/LocaleContext';

const TeamLink = styled(Link)`
  color: inherit;
  text-decoration: underline;
  text-decoration-thickness: 1px;
  text-underline-offset: 3px;

  &:hover {
    text-decoration-thickness: 2px;
  }
`;
/** O texto que abre a história. */
export const Tap = styled.button`
  padding: 0;
  border: 0;
  background: none;
  color: inherit;
  font: inherit;
  text-align: left;
  overflow-wrap: anywhere;

  &:hover {
    text-decoration: underline;
  }
`;
/** Como `Tap`, mas dentro da frase: um botão não quebra a linha no meio e come o espaço da ponta. */
const Words = styled.span`
  cursor: pointer;

  &:hover {
    text-decoration: underline;
  }
`;
const More = styled(Tap)`
  margin-left: 8px;
  color: var(--ink-2);
  font-size: var(--text-sm);
  font-weight: 500;
  text-decoration: underline;
  text-underline-offset: 3px;
`;

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** "Marquinhos Santos" é gente: depois de um nome próprio, ou de "dos", o trecho não é o time. */
const SURNAME = /(?:\p{Lu}\p{Ll}{3,}|dos)\s$/u;

function cut(text: string, mentions: Mention[]): (string | Mention)[] {
  if (!mentions.length) return [text];
  const spelled = [...mentions].sort((a, b) => b.text.length - a.text.length);
  const find = new RegExp(`(?<![\\p{L}\\p{N}])(?:${spelled.map((m) => escape(m.text)).join('|')})(?![\\p{L}\\p{N}])`, 'gu');
  const parts: (string | Mention)[] = [];
  let from = 0;
  for (const hit of text.matchAll(find)) {
    if (hit[0] === 'Santos' && SURNAME.test(text.slice(0, hit.index))) continue;
    if (hit.index > from) parts.push(text.slice(from, hit.index));
    parts.push(spelled.find((m) => m.text === hit[0])!);
    from = hit.index + hit[0].length;
  }
  if (from < text.length) parts.push(text.slice(from));
  return parts;
}

/** Um texto em que o nome de cada time leva à página dele. */
export function Linked({ text, mentions }: { text: string; mentions: Mention[] }) {
  const parts = useMemo(() => cut(text, mentions), [text, mentions]);
  return (
    <>
      {parts.map((p, i) =>
        typeof p === 'string' ? (
          <Fragment key={i}>{p}</Fragment>
        ) : (
          <TeamLink key={i} to={`/times/${p.slug}`} onClick={(e) => e.stopPropagation()}>
            {p.text}
          </TeamLink>
        )
      )}
    </>
  );
}

/** Um título que abre alguma coisa, menos nos nomes de time, que levam ao time. */
export function LinkedTitle({ text, mentions, onOpen }: { text: string; mentions: Mention[]; onOpen: () => void }) {
  const { t } = useT();
  const parts = useMemo(() => cut(text, mentions), [text, mentions]);
  const plain = parts.some((p) => typeof p === 'string' && /\p{L}/u.test(p));
  return (
    <>
      {parts.map((p, i) =>
        typeof p !== 'string' ? (
          <TeamLink key={i} to={`/times/${p.slug}`}>
            {p.text}
          </TeamLink>
        ) : plain && /[\p{L}\p{N}]/u.test(p) ? (
          <Words key={i} role="button" tabIndex={0} onClick={onOpen} onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), onOpen())}>
            {p}
          </Words>
        ) : (
          <Fragment key={i}>{p}</Fragment>
        )
      )}
      {!plain && <More onClick={onOpen}>{t('team.details')}</More>}
    </>
  );
}

/** Os dois times de um jogo, como aparecem escritos: "Caxias (Joinville)" também é só "Caxias". */
export const mentionsOf = (match: Pick<Match, 'home' | 'away'>): Mention[] =>
  [match.home, match.away].flatMap((name) => [...new Set([name, name.replace(/\s*\(.*\)$/, '')])].map((text) => ({ text, slug: slug(name) })));

/** Placar em que cada time leva à página dele e o resultado leva ao jogo. `self` é o time da página em que se está. */
export function MatchNames({ match, self }: { match: Match; self?: string }) {
  const game = `/jogos/${match.id}`;
  const team = (name: string) => (slug(name) === self ? <Link to={game}>{name}</Link> : <TeamLink to={`/times/${slug(name)}`}>{name}</TeamLink>);
  return (
    <>
      {team(match.home)} <Link to={game}>{match.homeScore === null ? 'x' : `${match.homeScore} x ${match.awayScore}`}</Link> {team(match.away)}
    </>
  );
}

