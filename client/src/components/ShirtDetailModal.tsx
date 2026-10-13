import { useEffect, useState } from 'react';
import styled from 'styled-components';
import type { Shirt } from '@/types';
import { getRarity, RARITY_VARS } from '@/utils/shirtHelpers';
import { ShirtViewer3D } from '@/components/ShirtViewer3D';
import { CommentsPanel } from '@/components/CommentsPanel';
import { Overlay, ModalBox, CloseX, ModalActions, Button, TagChip, RarityChip } from '@/components/ui';
import { CloseIcon, HeartIcon } from '@/components/icons';
import { useT } from '@/contexts/LocaleContext';
import * as api from '@/utils/api';

const Grid = styled.div`
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 22px;
  margin-top: 16px;

  @media (max-width: 600px) {
    grid-template-columns: 1fr;
  }
`;

const ViewerTabs = styled.div`
  display: flex;
  gap: 8px;
  margin-bottom: 11px;
`;

const ViewerTab = styled.button<{ $active: boolean }>`
  font-size: 11px;
  text-transform: uppercase;
  font-weight: 700;
  letter-spacing: 0.3px;
  padding: 7px 13px;
  border-radius: 8px;
  cursor: pointer;
  border: 1px solid var(--border-hairline);
  background: ${({ $active, theme }) => ($active ? 'var(--text-primary)' : 'transparent')};
  color: ${({ $active, theme }) => ($active ? 'var(--bg)' : 'var(--text-secondary)')};
`;

const PhotoPane = styled.div`
  height: 270px;
  border-radius: 12px;
  overflow: hidden;
  position: relative;
  background: var(--surface-2);
  display: flex;
  align-items: center;
  justify-content: center;
`;

const PhotoThumb = styled.div<{ $img: string | null }>`
  width: 165px;
  height: 195px;
  background: ${({ $img }) => ($img ? `url(${$img})` : 'transparent')};
  background-size: cover;
  background-position: center;
  filter: drop-shadow(0 10px 20px rgba(0, 0, 0, 0.5));
`;

const DetailGallery = styled.div`
  display: flex;
  gap: 6px;
  margin-top: 9px;
  flex-wrap: wrap;

  img {
    width: 42px;
    height: 42px;
    object-fit: cover;
    border-radius: 6px;
    border: 1px solid var(--border-hairline);
    cursor: pointer;
  }
`;

const SpecList = styled.div`
  border: 1px solid var(--border-hairline);
  border-radius: 12px;
  padding: 14px 16px;
`;

const SpecRow = styled.div`
  display: flex;
  justify-content: space-between;
  padding: 7px 0;
  border-bottom: 1px solid var(--border-hairline);
  gap: 10px;
  font-size: 12.5px;

  &:last-child {
    border-bottom: none;
  }

  span:first-child {
    color: var(--text-tertiary);
    text-transform: uppercase;
    letter-spacing: 0.4px;
    font-size: 10px;
    flex-shrink: 0;
  }

  span:last-child {
    font-weight: 600;
    text-align: right;
  }
`;

const SpecDetails = styled.div`
  margin-top: 11px;
  padding-top: 11px;
  border-top: 1px solid var(--border-hairline);
  line-height: 1.6;
  color: var(--text-secondary);
  font-size: 12.5px;
`;

const PriceTag = styled.span`
  bottom: 8px;
  left: 8px;
  font-size: 9px;
  text-transform: uppercase;
  letter-spacing: 0.4px;
  padding: 3px 8px;
  border-radius: 6px;
  font-weight: 700;
  z-index: 2;
  background: var(--success);
  color: rgb(4, 22, 12) !important;
`;

const DetailActions = styled.div`
  display: flex;
  gap: 9px;
  margin-top: 16px;
  justify-content: flex-end;
`;

const LikeButton = styled.button<{ $liked: boolean }>`
  display: flex;
  align-items: center;
  gap: 6px;
  background: none;
  border: none;
  padding: 0;
  cursor: pointer;
  font-weight: 700;
  color: ${({ $liked }) => ($liked ? 'var(--danger)' : 'var(--text-primary)')};

  svg {
    fill: ${({ $liked }) => ($liked ? 'currentColor' : 'none')};
  }
`;

interface ShirtDetailModalProps {
  open: boolean;
  shirt: Shirt | null;
  onClose: () => void;
  isOwner?: boolean;
  onEdit?: (shirt: Shirt) => void;
  onDelete?: (id: string) => void;
}

export function ShirtDetailModal({ open, shirt, onClose, isOwner = true, onEdit, onDelete }: ShirtDetailModalProps) {
  const { t } = useT();
  const [tab, setTab] = useState<'photo' | '3d'>('photo');
  const [liked, setLiked] = useState(false);
  const [likeCount, setLikeCount] = useState(0);

  useEffect(() => {
    if (shirt) {
      setLiked(shirt.likedByMe);
      setLikeCount(shirt.likeCount);
    }
  }, [shirt?.id]);

  if (!shirt) return <Overlay $open={open} />;

  const rarity = getRarity(shirt);
  const tags = shirt.tags ? shirt.tags.split(',').map((t) => t.trim()).filter(Boolean) : [];

  function handleClose() {
    setTab('photo');
    onClose();
  }

  async function handleToggleLike() {
    const wasLiked = liked;
    setLiked(!wasLiked);
    setLikeCount((c) => c + (wasLiked ? -1 : 1));
    try {
      const res = await api.toggleFeedLike(shirt!.id);
      setLiked(res.likedByMe);
      setLikeCount(res.likeCount);
    } catch (e) {
      console.error('Falha ao curtir', e);
      setLiked(wasLiked);
      setLikeCount((c) => c + (wasLiked ? 1 : -1));
    }
  }

  return (
    <Overlay $open={open}>
      <ModalBox $wide>
        <CloseX onClick={handleClose}>
          <CloseIcon size={16} />
        </CloseX>
        <h2>{shirt.name}</h2>
        <Grid>
          <div>
            <ViewerTabs>
              <ViewerTab $active={tab === 'photo'} onClick={() => setTab('photo')}>
                {t('shirtDetail.tabPhoto')}
              </ViewerTab>
              <ViewerTab $active={tab === '3d'} onClick={() => setTab('3d')}>
                {t('shirtDetail.tab3d')}
              </ViewerTab>
            </ViewerTabs>
            {tab === 'photo' ? (
              <PhotoPane>
                <PhotoThumb $img={shirt.front} />
              </PhotoPane>
            ) : (
              <ShirtViewer3D shirt={shirt} />
            )}
            {shirt.gallery.length > 0 && (
              <DetailGallery>
                {shirt.gallery.map((g, i) => (
                  <img key={i} src={g} alt={`detalhe ${i + 1}`} />
                ))}
              </DetailGallery>
            )}
          </div>

          <div>
            <SpecList>
              <SpecRow>
                <span>{t('shirtDetail.team')}</span>
                <span>{shirt.team || '—'}</span>
              </SpecRow>
              <SpecRow>
                <span>{t('shirtDetail.year')}</span>
                <span>{shirt.year || '—'}</span>
              </SpecRow>
              <SpecRow>
                <span>{t('shirtDetail.type')}</span>
                <span>{shirt.type}</span>
              </SpecRow>
              <SpecRow>
                <span>{t('shirtDetail.model')}</span>
                <span>{shirt.model}</span>
              </SpecRow>
              <SpecRow>
                <span>{t('shirtDetail.size')}</span>
                <span>{shirt.size || '—'}</span>
              </SpecRow>
              <SpecRow>
                <span>{t('shirtDetail.condition')}</span>
                <span>{shirt.condition || '—'}</span>
              </SpecRow>
              <SpecRow>
                <span>{t('shirtDetail.rarity')}</span>
                <span>
                  <RarityChip $color={RARITY_VARS[rarity]}>{t(`rarity.${rarity}`)}</RarityChip>
                </span>
              </SpecRow>
              {shirt.status === 'venda' && (
                <SpecRow>
                  <span>{t('shirtDetail.price')}</span>
                  <span>
                    <PriceTag>R$ {shirt.price || '—'}</PriceTag>
                  </span>
                </SpecRow>
              )}
              {shirt.status === 'troca' && (
                <SpecRow>
                  <span>{t('shirtDetail.status')}</span>
                  <span>{t('status.tradeAvailable')}</span>
                </SpecRow>
              )}
              {shirt.status === 'colecao' && (
                <SpecRow>
                  <span>{t('shirtDetail.status')}</span>
                  <span>{t('status.colecao')}</span>
                </SpecRow>
              )}
              <SpecRow>
                <span>{t('shirtDetail.feedLikes')}</span>
                <span>
                  <LikeButton $liked={liked} onClick={handleToggleLike}>
                    <HeartIcon size={15} />
                    {likeCount}
                  </LikeButton>
                </span>
              </SpecRow>
              {tags.length > 0 && (
                <SpecRow>
                  <span>{t('shirtDetail.tags')}</span>
                  <span>
                    {tags.map((tag) => (
                      <TagChip key={tag}>{tag}</TagChip>
                    ))}
                  </span>
                </SpecRow>
              )}
              {shirt.details && <SpecDetails>{shirt.details}</SpecDetails>}
            </SpecList>

            {isOwner && (
              <DetailActions>
                <Button
                  $variant="danger"
                  onClick={() => {
                    if (confirm(t('shirtDetail.confirmDelete'))) {
                      onDelete?.(shirt.id);
                      handleClose();
                    }
                  }}
                >
                  {t('common.delete')}
                </Button>
                <Button $variant="solid" onClick={() => onEdit?.(shirt)}>
                  {t('common.edit')}
                </Button>
              </DetailActions>
            )}

            <CommentsPanel shirtId={shirt.id} />
          </div>
        </Grid>
      </ModalBox>
    </Overlay>
  );
}
