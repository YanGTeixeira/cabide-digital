import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import styled from 'styled-components';
import type { Notice } from '@/types';
import * as api from '@/utils/api';
import { formatPrice, timeAgo } from '@/utils/format';
import { useT } from '@/contexts/LocaleContext';
import { useViewAs } from '@/contexts/ViewAsContext';
import { useTitle } from '@/hooks/useTitle';
import { Avatar, ButtonLink, EmptyState, ErrorState, Loading } from '@/components/ui';

const Column = styled.div`
  max-width: 680px;
  margin: 0 auto;
`;
const List = styled.ul`
  margin: 20px 0 0;
  padding: 0;
  list-style: none;

  > li {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr) auto;
    gap: 14px;
    padding: 16px 12px;
    border-bottom: 1px solid var(--line);
  }
  > li.new {
    background: var(--surface);
  }
  p {
    margin: 0;
    line-height: 1.45;
    overflow-wrap: anywhere;
  }
  .new .what {
    font-weight: 650;
  }
  .what:hover {
    text-decoration: underline;
  }
  .more {
    margin-top: 3px;
    color: var(--ink-2);
    font-size: var(--text-sm);
  }
  .deal {
    color: var(--accent-text);
    font-weight: 650;
  }
  .talk {
    margin-top: 10px;
  }
  .photo {
    width: 52px;
    height: 65px;
    border-radius: 4px;
    object-fit: cover;
  }
`;

function useDestination() {
  const { t } = useT();
  return (n: Notice) => {
    const talk = (key: 'notices.askText' | 'wishes.haveText') => `/mensagens/${n.from.id}?texto=${encodeURIComponent(t(key, { name: n.shirt!.name }))}`;
    if (n.kind === 'deal') return { to: `/negociacoes/${n.deal}` };
    if (n.kind === 'friend') return { to: `/pessoas/${n.from.id}` };
    if (n.kind === 'found') return { to: `/camisas/${n.shirt!.id}`, talk: talk('notices.askText') };
    if (n.kind === 'wanted') return { to: `/pessoas/${n.from.id}/procuradas`, talk: talk('wishes.haveText') };
    if (n.post) return { to: `/publicacoes/${n.post.id}` };
    return { to: `/camisas/${n.shirt!.id}` };
  };
}

export function NoticesPage() {
  const { t, locale } = useT();
  const { viewAs } = useViewAs();
  const destination = useDestination();
  const queryClient = useQueryClient();
  const query = useQuery({ queryKey: ['notices'], queryFn: api.fetchNotices, staleTime: 0 });
  useTitle(t('notices.title'));
  const newest = query.data?.notices.find((n) => !n.read)?.id;
  // abrir a página é ler; o destaque do que era novo fica até sair dela
  useEffect(() => {
    if (newest && !viewAs) api.readNotices(newest).then(() => queryClient.invalidateQueries({ queryKey: ['noticeCount'] }), () => {});
  }, [newest, viewAs, queryClient]);

  if (query.isError) return <ErrorState error={query.error} onRetry={query.refetch} />;
  if (!query.data) return <Loading />;
  const { notices } = query.data;
  return (
    <Column>
      <h1>{t('notices.title')}</h1>
      {!notices.length && <EmptyState>{t('notices.empty')}</EmptyState>}
      <List>
        {notices.map((n) => {
          const { to, talk } = destination(n);
          return (
            <li key={n.id} className={n.read ? undefined : 'new'}>
              <Link to={`/pessoas/${n.from.id}`} aria-label={n.from.name}>
                <Avatar person={n.from} />
              </Link>
              <div>
                <p>
                  <Link className="what" to={to}>
                    {t(n.kind === 'deal' ? `deal.event.${n.event!}` : `notices.${n.kind}`, { name: n.from.name, shirt: n.shirt?.name ?? (n.post?.text ? t('notices.postNamed', { text: n.post.text }) : t('notices.post')) })}
                  </Link>
                </p>
                {n.text && <p className="more">{n.text}</p>}
                {n.kind === 'found' && n.shirt!.status !== 'colecao' && (
                  <p className="more deal">{[t(`status.${n.shirt!.status}`), n.shirt!.status === 'venda' && n.shirt!.price != null && formatPrice(n.shirt!.price, locale)].filter(Boolean).join(': ')}</p>
                )}
                <p className="more">{timeAgo(n.createdAt, locale)}</p>
                {talk && !viewAs && (
                  <ButtonLink className="talk" to={talk}>
                    {t('notices.talk')}
                  </ButtonLink>
                )}
              </div>
              {n.post?.thumb && (
                <Link to={to} tabIndex={-1} aria-hidden>
                  <img className="photo" src={api.mediaUrl(n.post.thumb)} alt="" loading="lazy" />
                </Link>
              )}
              {n.shirt?.thumb && (
                <Link to={`/camisas/${n.shirt.id}`} tabIndex={-1} aria-hidden>
                  <img className="photo" src={api.mediaUrl(n.shirt.thumb)} alt="" loading="lazy" />
                </Link>
              )}
            </li>
          );
        })}
      </List>
    </Column>
  );
}
