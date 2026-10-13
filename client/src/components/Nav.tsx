import styled from 'styled-components';
import type { ViewName } from '@/types';
import { ShirtIcon, LayersIcon, UserIcon, SearchIcon, PlusIcon, LogOutIcon, ChatIcon } from '@/components/icons';
import { useT } from '@/contexts/LocaleContext';
import { LOCALES } from '@/i18n/translations';

const Bar = styled.header`
  position: sticky;
  top: 0;
  z-index: 50;
  display: flex;
  align-items: center;
  gap: 28px;
  padding: 16px 24px;
  background: rgba(10, 11, 15, 0.85);
  backdrop-filter: blur(16px);
  border-bottom: 1px solid var(--border-hairline);

  @media (max-width: 720px) {
    position: fixed;
    left: 0;
    right: 0;
    bottom: 0;
    top: auto;
    height: 64px;
    padding: 0;
    border-top: 1px solid var(--border-hairline);
    border-bottom: none;
    justify-content: space-around;
    background: rgba(12, 13, 17, 0.92);
    z-index: 60;
  }
`;

const Brand = styled.div`
  display: flex;
  align-items: center;
  gap: 9px;
  font-weight: 800;
  font-size: 15px;
  letter-spacing: -0.2px;

  svg {
    color: var(--accent);
  }

  @media (max-width: 720px) {
    display: none;
  }
`;

const Tabs = styled.nav`
  display: flex;
  gap: 4px;

  @media (max-width: 720px) {
    flex: 1;
    justify-content: space-around;
  }
`;

const TabBtn = styled.button<{ $active: boolean }>`
  position: relative;
  display: flex;
  align-items: center;
  gap: 7px;
  padding: 8px 14px;
  border-radius: 9px;
  background: ${({ $active, theme }) => ($active ? 'var(--surface-2)' : 'none')};
  border: none;
  color: ${({ $active, theme }) => ($active ? 'var(--text-primary)' : 'var(--text-secondary)')};
  font-weight: 600;
  font-size: 13.5px;
  cursor: pointer;

  @media (max-width: 720px) {
    flex-direction: column;
    gap: 3px;
    font-size: 9.5px;
    padding: 8px 6px;
    border-radius: 0;
    background: none !important;
    color: ${({ $active, theme }) => ($active ? 'var(--accent)' : 'var(--text-tertiary)')};
  }
`;

const NavUnreadDot = styled.span`
  position: absolute;
  top: 4px;
  right: 6px;
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--danger);
  border: 1.5px solid var(--bg);

  @media (max-width: 720px) {
    top: 2px;
    right: 14px;
  }
`;

const Actions = styled.div`
  display: flex;
  align-items: center;
  gap: 10px;
  margin-left: auto;

  @media (max-width: 720px) {
    margin-left: 0;
  }
`;

const SearchWrap = styled.div`
  position: relative;
  display: flex;
  align-items: center;

  svg {
    position: absolute;
    left: 11px;
    color: var(--text-tertiary);
  }

  @media (max-width: 720px) {
    display: none;
  }
`;

const SearchInput = styled.input`
  background: var(--surface-1);
  border: 1px solid var(--border-hairline);
  color: var(--text-primary);
  font-size: 13px;
  padding: 8px 13px 8px 34px;
  border-radius: 9px;
  width: 180px;
  outline: none;

  &::placeholder {
    color: var(--text-tertiary);
  }
  &:focus {
    border-color: var(--accent);
  }
`;

const AddBtn = styled.button`
  display: flex;
  align-items: center;
  gap: 7px;
  background: var(--accent);
  color: var(--text-on-accent);
  border: none;
  padding: 9px 16px;
  border-radius: 9px;
  font-weight: 700;
  font-size: 13px;
  cursor: pointer;
  white-space: nowrap;

  &:hover {
    filter: brightness(1.07);
  }

  @media (max-width: 720px) {
    width: 48px;
    height: 48px;
    border-radius: 50%;
    padding: 0;
    justify-content: center;
    margin-top: -22px;
    border: 4px solid var(--bg);
    box-shadow: 0 8px 18px rgba(217, 165, 95, 0.3);

    span {
      display: none;
    }
  }
`;

const LogoutBtn = styled.button`
  display: flex;
  align-items: center;
  color: var(--text-tertiary);
  background: none;
  border: none;
  cursor: pointer;
  padding: 8px;

  &:hover {
    color: var(--danger);
  }

  @media (max-width: 720px) {
    display: none;
  }
`;

const LangSwitch = styled.div`
  display: flex;
  gap: 2px;
  background: var(--surface-1);
  border: 1px solid var(--border-hairline);
  border-radius: var(--radius-md);
  padding: 2px;

  @media (max-width: 720px) {
    display: none;
  }
`;

const LangBtn = styled.button<{ $active: boolean }>`
  padding: 5px 8px;
  border-radius: var(--radius-sm);
  border: none;
  background: ${({ $active }) => ($active ? 'var(--accent)' : 'transparent')};
  color: ${({ $active }) => ($active ? 'var(--text-on-accent)' : 'var(--text-tertiary)')};
  font-size: 10.5px;
  font-weight: 700;
  cursor: pointer;
`;

interface NavProps {
  active: ViewName;
  onChange: (v: ViewName) => void;
  search: string;
  onSearchChange: (v: string) => void;
  onAdd: () => void;
  onLogout: () => void;
  unreadMessages?: number;
}

export function Nav({ active, onChange, search, onSearchChange, onAdd, onLogout, unreadMessages = 0 }: NavProps) {
  const { t, locale, setLocale } = useT();
  return (
    <Bar>
      <Brand>
        <ShirtIcon size={21} />
        {t('app.name')}
      </Brand>
      <Tabs>
        <TabBtn $active={active === 'collection'} onClick={() => onChange('collection')}>
          <ShirtIcon size={17} />
          {t('nav.collection')}
        </TabBtn>
        <TabBtn $active={active === 'feed'} onClick={() => onChange('feed')}>
          <LayersIcon size={17} />
          {t('nav.feed')}
        </TabBtn>
        <TabBtn $active={active === 'messages'} onClick={() => onChange('messages')}>
          <ChatIcon size={17} />
          {t('nav.messages')}
          {unreadMessages > 0 && <NavUnreadDot />}
        </TabBtn>
        <TabBtn $active={active === 'profile'} onClick={() => onChange('profile')}>
          <UserIcon size={17} />
          {t('nav.profile')}
        </TabBtn>
      </Tabs>
      <Actions>
        <SearchWrap>
          <SearchIcon size={15} />
          <SearchInput type="text" placeholder={t('nav.search')} value={search} onChange={(e) => onSearchChange(e.target.value)} />
        </SearchWrap>
        <LangSwitch>
          {LOCALES.map((l) => (
            <LangBtn key={l.code} $active={locale === l.code} onClick={() => setLocale(l.code)}>
              {l.label}
            </LangBtn>
          ))}
        </LangSwitch>
        <AddBtn onClick={onAdd}>
          <PlusIcon size={16} />
          <span>{t('nav.addShirt')}</span>
        </AddBtn>
        <LogoutBtn onClick={onLogout} title={t('nav.logout')}>
          <LogOutIcon size={17} />
        </LogoutBtn>
      </Actions>
    </Bar>
  );
}
