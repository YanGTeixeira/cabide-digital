import { memo } from 'react';
import { Link } from 'react-router-dom';
import styled from 'styled-components';
import type { ShirtSummary } from '@/types';
import { mediaUrl } from '@/utils/api';
import { formatPrice } from '@/utils/format';
import { useT } from '@/contexts/LocaleContext';
import { useFavorite } from '@/hooks/shirts';
import { HeartIcon, LockIcon, UsersIcon } from '@/components/icons';

const Rail = styled.ul`
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(176px, 1fr));
  gap: 36px 28px;
  margin: 0;
  padding: 0;
  list-style: none;
  overflow: hidden;

  @media (max-width: 720px) {
    grid-template-columns: 1fr 1fr;
    column-gap: 16px;
  }
`;

const Item = styled.li`
  position: relative;
  min-width: 0;

  > a {
    display: block;
    /* o navegador pula o desenho do que está fora da tela: coleções grandes rolam leves */
    content-visibility: auto;
    contain-intrinsic-size: auto 330px;
    overflow-clip-margin: 12px;
  }

  /* o trilho: cada peça o desenha até o fim da linha, e a lista corta a sobra */
  &::before {
    content: '';
    position: absolute;
    top: 8px;
    left: 0;
    width: 1300px;
    height: 4px;
    background: var(--steel);
  }
`;

const Hanging = styled.div`
  transform-origin: 50% 8px;
  transition: transform 0.35s cubic-bezier(0.3, 1.6, 0.5, 1);

  @media (hover: hover) {
    ${Item}:hover & {
      transform: rotate(-1.6deg);
    }
  }
`;

const Hook = styled.svg`
  display: block;
  position: relative;
  margin: 0 auto -1px;
  color: var(--ink-2);
`;

const Photo = styled.div`
  aspect-ratio: 4 / 5;
  overflow: hidden;
  border-radius: var(--radius-photo);
  background: var(--surface-2);

  img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }
`;

const Name = styled.div`
  margin-top: 12px;
  overflow: hidden;
  font-weight: 650;
  line-height: 1.3;
  text-overflow: ellipsis;
  white-space: nowrap;
`;
const Meta = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
  color: var(--ink-2);
  font-size: var(--text-sm);

  span:first-child {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
`;
const Offer = styled.div<{ $status: 'venda' | 'troca' }>`
  color: var(${({ $status }) => ($status === 'venda' ? '--sale' : '--trade')});
  font-size: var(--text-sm);
  font-weight: 700;
`;

const FavoriteButton = styled.button`
  position: absolute;
  top: 44px;
  right: 6px;
  display: grid;
  place-items: center;
  width: 40px;
  height: 40px;
  border: 0;
  border-radius: 50%;
  background: rgba(15, 23, 29, 0.55);
  color: #fff;

  &[aria-pressed='true'] svg {
    fill: currentColor;
  }
  @media (hover: hover) {
    opacity: 0;
    &[aria-pressed='true'],
    &:focus-visible,
    ${Item}:hover & {
      opacity: 1;
    }
  }
`;

const Tile = memo(function Tile({ shirt }: { shirt: ShirtSummary }) {
  const { t, locale } = useT();
  const favorite = useFavorite();
  const PrivacyIcon = { public: null, friends: UsersIcon, private: LockIcon }[shirt.visibility];
  return (
    <Item>
      <Link to={`/camisas/${shirt.id}`}>
        <Hanging>
          <Hook width="34" height="34" viewBox="0 0 34 34" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden>
            <path d="M12 10a5 5 0 1 1 7.500 4.300c-1.700 1-2.500 1.900-2.500 3.700v3M17 21 5 33M17 21l12 12" />
          </Hook>
          <Photo style={shirt.color ? { background: shirt.color } : undefined}>
            {shirt.thumb && <img src={mediaUrl(shirt.thumb)} alt="" loading="lazy" decoding="async" />}
          </Photo>
        </Hanging>
        <Name>{shirt.name}</Name>
        <Meta>
          {shirt.team && <span>{shirt.team}</span>}
          {shirt.year && <span>{shirt.year}</span>}
          {shirt.isMine && PrivacyIcon && (
            <span title={t(`visibility.${shirt.visibility}`)}>
              <PrivacyIcon size={14} />
              <span className="sr-only">{t(`visibility.${shirt.visibility}`)}</span>
            </span>
          )}
        </Meta>
        {shirt.status !== 'colecao' && (
          <Offer $status={shirt.status}>
            {shirt.status === 'venda' && shirt.price != null ? formatPrice(shirt.price, locale) : t(`status.${shirt.status}`)}
          </Offer>
        )}
      </Link>
      {shirt.isMine && (
        <FavoriteButton
          aria-pressed={shirt.favorite}
          aria-label={t(shirt.favorite ? 'favorite.remove' : 'favorite.add')}
          onClick={() => favorite.mutate({ id: shirt.id, favorite: !shirt.favorite })}
        >
          <HeartIcon size={18} />
        </FavoriteButton>
      )}
    </Item>
  );
});

export function ShirtRail({ shirts }: { shirts: ShirtSummary[] }) {
  return (
    <Rail>
      {shirts.map((s) => (
        <Tile key={s.id} shirt={s} />
      ))}
    </Rail>
  );
}
