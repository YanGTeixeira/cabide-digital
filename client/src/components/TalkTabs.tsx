import { NavLink } from 'react-router-dom';
import styled from 'styled-components';
import { useQuery } from '@tanstack/react-query';
import * as api from '@/utils/api';
import { useT } from '@/contexts/LocaleContext';

const Tabs = styled.nav`
  display: flex;
  gap: 6px;
  height: 42px;
  margin-bottom: 14px;

  a {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 0 16px;
    border-radius: 21px;
    color: var(--ink-2);
    font-weight: 600;
  }
  a:hover {
    background: var(--surface-2);
  }
  a.active {
    background: var(--ink);
    color: var(--bg);
  }
  span {
    min-width: 20px;
    padding: 0 6px;
    border-radius: 10px;
    background: var(--accent);
    color: var(--on-accent);
    font-size: 0.75rem;
    line-height: 20px;
    text-align: center;
  }
`;

export const useDealCount = () => useQuery({ queryKey: ['dealCount'], queryFn: api.fetchDealCount, refetchInterval: 30_000 });

/** Conversar e negociar são a mesma parte do site. */
export function TalkTabs() {
  const { t } = useT();
  const unread = useQuery({ queryKey: ['unread'], queryFn: api.fetchUnreadCount });
  const deals = useDealCount();
  return (
    <Tabs aria-label={t('nav.messages')}>
      <NavLink to="/mensagens">
        {t('deal.chats')}
        {!!unread.data?.count && <span>{unread.data.count}</span>}
      </NavLink>
      <NavLink to="/negociacoes">
        {t('deal.title')}
        {!!deals.data?.count && <span>{deals.data.count}</span>}
      </NavLink>
    </Tabs>
  );
}
