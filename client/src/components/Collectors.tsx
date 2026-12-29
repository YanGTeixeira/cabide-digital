import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import styled from 'styled-components';
import type { Person, Relationship } from '@/types';
import * as api from '@/utils/api';
import { useAuth } from '@/contexts/AuthContext';
import { useT } from '@/contexts/LocaleContext';
import { Avatar } from '@/components/ui';
import { FriendActions } from '@/components/FriendActions';

const Box = styled.section`
  ul {
    display: grid;
    gap: 12px;
    margin: 14px 0 0;
    padding: 0;
    list-style: none;
  }
  li {
    display: grid;
    align-content: space-between;
    gap: 12px;
    padding: 14px;
    border-radius: var(--radius-lg);
    background: var(--surface);
  }
  .who {
    display: flex;
    align-items: center;
    gap: 11px;
    line-height: 1.35;
  }
  .who b {
    display: block;
    overflow-wrap: anywhere;
    font-weight: 650;
  }
  .who:hover b {
    text-decoration: underline;
  }
  small {
    color: var(--ink-2);
    font-size: var(--text-sm);
  }
  .shirts {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 6px;
  }
  .shirts img {
    width: 100%;
    aspect-ratio: 4 / 5;
    border-radius: var(--radius-photo);
    background: var(--surface-2);
    object-fit: cover;
  }
  /* no telefone vira uma fila que corre para o lado */
  @media (max-width: 980px) {
    ul {
      display: flex;
      margin-inline: -16px;
      padding-inline: 16px;
      overflow-x: auto;
      scroll-snap-type: x proximity;
      scroll-padding: 16px;
      scrollbar-width: none;
    }
    li {
      flex: 0 0 236px;
      scroll-snap-align: start;
    }
    .shirts {
      display: none;
    }
  }
`;

/** Gente com camisas dos mesmos times. */
export function Collectors() {
  const { t } = useT();
  const people = useQuery({ queryKey: ['suggestions'], queryFn: api.fetchSuggestions, select: (d) => d.people, staleTime: 5 * 60_000 }).data;
  const { user } = useAuth();
  const mine = useQuery({ queryKey: ['friends'], queryFn: api.fetchFriends, enabled: !!user }).data;
  const friends = user ? mine : { friends: [], incoming: [], outgoing: [] };
  if (!people?.length || !friends) return null;
  // quem acabou de ser adicionado continua na lista, com o pedido à vista
  const has = (list: Person[], id: string) => list.some((p) => p.id === id);
  const relationship = (id: string): Relationship =>
    has(friends.friends, id) ? 'friends' : has(friends.incoming, id) ? 'incoming' : has(friends.outgoing, id) ? 'outgoing' : 'none';
  return (
    <Box>
      <h2>{t('feed.collectors')}</h2>
      <ul>
        {people.map((p) => (
          <li key={p.id}>
            <Link className="who" to={`/pessoas/${p.id}`}>
              <Avatar person={p} size={44} />
              <span>
                <b>{p.name}</b>
                <small>{p.team ? t('feed.sharedTeam', { team: p.team }) : p.count === 1 ? t('collection.countOne') : t('collection.count', { n: p.count })}</small>
              </span>
            </Link>
            {p.thumbs.length > 0 && (
              <div className="shirts">
                {p.thumbs.map((src) => (
                  <img key={src} src={api.mediaUrl(src)} alt="" loading="lazy" />
                ))}
              </div>
            )}
            <FriendActions person={p} relationship={relationship(p.id)} />
          </li>
        ))}
      </ul>
    </Box>
  );
}
