import styled from 'styled-components';
import type { Shirt } from '@/types';
import { getRarity, RARITY_VARS } from '@/utils/shirtHelpers';
import { HeartIcon } from '@/components/icons';
import { useT } from '@/contexts/LocaleContext';

const Card = styled.div`
  background: var(--surface-1);
  border: 1px solid var(--border-hairline);
  border-radius: var(--radius-lg);
  overflow: hidden;
  cursor: pointer;
  transition: transform 0.16s ease, border-color 0.16s ease;

  &:hover {
    transform: translateY(-2px);
    border-color: var(--border-strong);
  }
`;

const Media = styled.div`
  position: relative;
  aspect-ratio: 1 / 1.05;
  background: var(--surface-2);
  display: flex;
  align-items: center;
  justify-content: center;
`;

const Thumb = styled.div<{ $img: string | null }>`
  width: 70%;
  height: 76%;
  background: ${({ $img }) => ($img ? `url(${$img})` : 'linear-gradient(160deg,#34363f,#212228)')};
  background-size: cover;
  background-position: center;
  filter: drop-shadow(0 8px 14px rgba(0, 0, 0, 0.5));
`;

const LikeBtn = styled.button<{ $liked: boolean }>`
  position: absolute;
  top: 9px;
  right: 9px;
  width: 26px;
  height: 26px;
  border-radius: 50%;
  background: rgba(0, 0, 0, 0.45);
  border: none;
  color: ${({ $liked, theme }) => ($liked ? 'var(--danger)' : '#fff')};
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  z-index: 2;

  svg {
    fill: ${({ $liked }) => ($liked ? 'currentColor' : 'none')};
  }
`;

const RarityPill = styled.div<{ $color: string }>`
  position: absolute;
  top: 9px;
  left: 9px;
  font-size: 8.5px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.4px;
  padding: 3px 7px;
  border-radius: 6px;
  z-index: 2;
  color: #0b0b0d;
  background: ${({ $color }) => $color};
`;

const StatusFlag = styled.div<{ $kind: 'venda' | 'troca' }>`
  position: absolute;
  bottom: 8px;
  left: 8px;
  font-size: 9px;
  text-transform: uppercase;
  letter-spacing: 0.4px;
  padding: 3px 8px;
  border-radius: 6px;
  font-weight: 700;
  z-index: 2;
  background: ${({ $kind, theme }) => ($kind === 'venda' ? 'var(--success)' : 'var(--info)')};
  color: ${({ $kind }) => ($kind === 'venda' ? '#04160c' : '#041233')};
`;

const Info = styled.div`
  padding: 11px 12px 12px;
`;

const Name = styled.div`
  font-weight: 600;
  font-size: 13px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
`;

const Meta = styled.div`
  font-size: 11px;
  color: var(--text-tertiary);
  margin-top: 3px;
  display: flex;
  justify-content: space-between;
`;

interface ShirtCardProps {
  shirt: Shirt;
  onOpen: (id: string) => void;
  onToggleFavorite: (id: string) => void;
}

export function ShirtCard({ shirt, onOpen, onToggleFavorite }: ShirtCardProps) {
  const { t } = useT();
  const rarity = getRarity(shirt);
  return (
    <Card onClick={() => onOpen(shirt.id)}>
      <Media>
        <RarityPill $color={RARITY_VARS[rarity]}>{t(`rarity.${rarity}`)}</RarityPill>
        <LikeBtn
          $liked={shirt.favorite}
          onClick={(e) => {
            e.stopPropagation();
            onToggleFavorite(shirt.id);
          }}
        >
          <HeartIcon size={13} />
        </LikeBtn>
        <Thumb $img={shirt.front} />
        {shirt.status === 'venda' && <StatusFlag $kind="venda">R$ {shirt.price || '—'}</StatusFlag>}
        {shirt.status === 'troca' && <StatusFlag $kind="troca">{t('status.troca')}</StatusFlag>}
      </Media>
      <Info>
        <Name>{shirt.name}</Name>
        <Meta>
          <span>{shirt.team || '—'}</span>
          <span>{shirt.year || ''}</span>
        </Meta>
      </Info>
    </Card>
  );
}
