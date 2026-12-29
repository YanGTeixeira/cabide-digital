import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import styled from 'styled-components';
import { useT } from '@/contexts/LocaleContext';
import { useViewAs } from '@/contexts/ViewAsContext';

const Bar = styled.div`
  position: sticky;
  top: var(--nav-height);
  z-index: 40;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: 4px 10px;
  padding: 5px 16px;
  background: var(--accent);
  color: var(--on-accent);
  font-weight: 600;

  button {
    min-height: 34px;
    padding: 0 12px;
    border: 1px solid transparent;
    border-radius: 17px;
    background: none;
    color: inherit;
    font-weight: 600;
  }
  button:hover,
  button[aria-pressed='true'] {
    border-color: currentColor;
  }
  button:focus-visible {
    outline-color: currentColor;
  }
`;

// telas que fazem parte da visita; nas outras (coleção, mensagens, edição), a prévia acaba
const VISIT = /^\/(pessoas\/|perfil$|salas\/(?!nova)[^/]+$|camisas\/(?!nova)[^/]+$|jogos\/|jogadores\/)/;

export function ViewAsBar() {
  const { t } = useT();
  const { viewAs, see } = useViewAs();
  const { pathname } = useLocation();
  const visiting = VISIT.test(pathname);
  useEffect(() => {
    if (viewAs && !visiting) see(null);
  }, [viewAs, visiting, see]);

  if (!viewAs || !visiting) return null;
  return (
    <Bar data-preview role="region" aria-label={t('viewAs.label')}>
      <span>{t('viewAs.label')}</span>
      <button aria-pressed={viewAs === 'public'} onClick={() => see('public')}>
        {t('viewAs.public')}
      </button>
      <button aria-pressed={viewAs === 'friends'} onClick={() => see('friends')}>
        {t('viewAs.friends')}
      </button>
      <button onClick={() => see(null)}>{t('viewAs.leave')}</button>
    </Bar>
  );
}
