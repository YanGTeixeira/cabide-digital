import { Fragment, lazy, Suspense, useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import styled from 'styled-components';
import type { Shirt } from '@/types';
import { ApiError, mediaUrl } from '@/utils/api';
import { formatPrice, slug, splitList } from '@/utils/format';
import { getRarity } from '@/utils/shirtHelpers';
import type { TKey } from '@/i18n/translations';
import { useAuth } from '@/contexts/AuthContext';
import { useFeedback } from '@/contexts/FeedbackContext';
import { useT } from '@/contexts/LocaleContext';
import { useTitle } from '@/hooks/useTitle';
import { useDeleteShirt, useShirt } from '@/hooks/shirts';
import { Avatar, Button, ButtonLink, ErrorState, Loading } from '@/components/ui';
import { Closed } from '@/components/Closed';
import { Comments } from '@/components/Comments';
import { ShirtRecord } from '@/components/ShirtRecord';
import { ReportButton } from '@/components/ReportButton';
import { ShirtQr } from '@/components/ShirtQr';
import { LikeButton } from '@/components/LikeButton';

// three.js é pesado: só baixa quando alguém abre o 3D
const ShirtViewer3D = lazy(() => import('@/components/ShirtViewer3D'));
const ShirtPoster = lazy(() => import('@/components/ShirtPoster'));

const Layout = styled.div`
  display: grid;
  grid-template-columns: minmax(0, 1.15fr) minmax(0, 1fr);
  align-items: start;
  gap: 48px;

  @media (max-width: 820px) {
    grid-template-columns: minmax(0, 1fr);
    gap: 24px;
  }
`;
const Gallery = styled.div`
  @media (min-width: 821px) {
    position: sticky;
    top: calc(var(--nav-height) + 24px);
  }
`;
const Stage = styled.div`
  height: min(68vh, 640px);
  overflow: hidden;
  border-radius: var(--radius-photo);
  background: var(--surface-2);

  img {
    width: 100%;
    height: 100%;
    object-fit: contain;
  }
  @media (max-width: 820px) {
    height: 56vh;
  }
`;
const Thumbs = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 12px;

  button {
    display: grid;
    place-items: center;
    width: 64px;
    height: 72px;
    padding: 0;
    overflow: hidden;
    border: 2px solid transparent;
    border-radius: 5px;
    background: var(--surface-2);
    font-weight: 700;
  }
  button[aria-pressed='true'] {
    border-color: var(--accent-text);
  }
  img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }
`;
const Info = styled.div`
  display: grid;
  gap: 24px;
`;
const Lead = styled.p`
  margin-top: 6px;
  color: var(--ink-2);
  font-size: var(--text-lg);
`;
const Offer = styled.p<{ $status: 'venda' | 'troca' }>`
  color: var(${({ $status }) => ($status === 'venda' ? '--sale' : '--trade')});
  font-size: var(--text-xl);
  font-stretch: 112%;
  font-weight: 700;
`;
const Specs = styled.dl`
  display: grid;
  grid-template-columns: auto 1fr;
  gap: 9px 28px;
  margin: 0;

  dt {
    color: var(--ink-2);
  }
  dd {
    margin: 0;
    font-weight: 600;
  }
`;
const PlayerLink = styled(Link)`
  text-decoration: underline;
`;
const Story = styled.p`
  max-width: 65ch;
  overflow-wrap: anywhere;
  white-space: pre-line;
`;
const Row = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
`;
const Invite = styled.section`
  display: grid;
  justify-items: start;
  gap: 14px;
  padding-top: 20px;
  border-top: 1px solid var(--line);
`;
const Owner = styled(Link)`
  display: inline-flex;
  align-items: center;
  gap: 10px;
  margin-right: auto;
  font-weight: 650;
`;

const thumbOf = (url: string) => (url.startsWith('/uploads/') ? url.replace(/\.webp$/, '_t.webp') : url);

/** `show` abre o 3D num ponto; muda de objeto a cada pedido, pra valer de novo no mesmo ponto. */
function ShirtGallery({ shirt, show }: { shirt: Shirt; show: { mark: string } | null }) {
  const { t } = useT();
  const from = useLocation().state as { view?: string } | null; // de uma sala, já abre no 3D
  const [selected, setSelected] = useState<string | '3d' | null>(from?.view === '3d' ? '3d' : null);
  const stageRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!show) return;
    setSelected('3d');
    stageRef.current?.scrollIntoView({ block: 'center' });
  }, [show]);
  const photos = [
    shirt.front && { url: shirt.front, label: t('shirtForm.front') },
    shirt.back && { url: shirt.back, label: t('shirtForm.back') },
    ...shirt.gallery.map((url, i) => ({ url, label: t('shirtDetail.photoN', { n: i + 1 }) })),
  ].filter((p) => !!p);
  const current = photos.find((p) => p.url === selected) ?? photos[0];

  return (
    <Gallery>
      <Stage ref={stageRef}>
        {selected === '3d' ? (
          <Suspense fallback={<Loading />}>
            <ShirtViewer3D key={shirt.id} shirt={shirt} focus={show?.mark ?? null} />
          </Suspense>
        ) : (
          current && <img src={mediaUrl(current.url)} alt={`${shirt.name}, ${current.label}`} />
        )}
      </Stage>
      {photos.length > 0 && (
        <Thumbs>
          {photos.map((p) => (
            <button key={p.url} aria-pressed={selected !== '3d' && p === current} aria-label={p.label} onClick={() => setSelected(p.url)}>
              <img src={mediaUrl(thumbOf(p.url))} alt="" />
            </button>
          ))}
          <button aria-pressed={selected === '3d'} aria-label={t('shirtDetail.tab3d')} onClick={() => setSelected('3d')}>
            3D
          </button>
        </Thumbs>
      )}
    </Gallery>
  );
}

export function ShirtPage() {
  const { id } = useParams();
  const { t, locale } = useT();
  const { user } = useAuth();
  const { confirm, notify } = useFeedback();
  const navigate = useNavigate();
  const query = useShirt(id);
  useTitle(query.data?.shirt.name);
  const remove = useDeleteShirt();
  const [qr, setQr] = useState(false);
  const [poster, setPoster] = useState(false);
  const [show, setShow] = useState<{ mark: string } | null>(null);

  if (query.isPending) return <Loading />;
  if (!user && query.error instanceof ApiError && query.error.status === 404) return <Closed />;
  if (query.isError) return <ErrorState error={query.error} onRetry={query.refetch} />;
  const { shirt, owner } = query.data;

  async function handleDelete() {
    if (!(await confirm({ message: t('shirtDetail.confirmDelete'), confirmLabel: t('common.delete') }))) return;
    remove.mutate(shirt.id, {
      onSuccess: () => {
        notify(t('shirtDetail.deleted'));
        navigate('/colecao', { replace: true });
      },
    });
  }

  const specs: [TKey, ReactNode][] = [
    ['shirtDetail.type', t(`type.${shirt.type}` as TKey)],
    ['shirtDetail.model', t(`model.${shirt.model}` as TKey)],
    ['record.player', shirt.player && <PlayerLink to={`/jogadores/${slug(shirt.player)}`}>{[shirt.player, shirt.number].filter(Boolean).join(', ')}</PlayerLink>],
    ['record.number', shirt.player ? '' : shirt.number],
    ['record.maker', shirt.maker],
    [
      'record.sponsors',
      splitList(shirt.sponsors).map((name, i) => (
        <Fragment key={name + i}>
          {i > 0 && ', '}
          {user && slug(name) ? <PlayerLink to={`/pessoas/${owner.id}/patrocinadores/${slug(name)}`}>{name}</PlayerLink> : name}
        </Fragment>
      )),
    ],
    ['record.edition', shirt.edition && t(`edition.${shirt.edition}`)],
    ['shirtDetail.size', shirt.size],
    ['record.grade', shirt.grade && t('record.gradeValue', { n: shirt.grade })],
    ['shirtDetail.condition', shirt.condition],
    ['shirtDetail.rarity', shirt.year || shirt.rarity ? t(`rarity.${getRarity(shirt)}`) : ''],
    ['shirtForm.tags', splitList(shirt.tags).join(', ')],
    ['visibility.label', shirt.isMine ? t(`visibility.${shirt.visibility}`) : ''],
  ];

  return (
    <Layout>
      <ShirtGallery key={shirt.id} shirt={shirt} show={show} />
      <Info>
        <div>
          <h1>{shirt.name}</h1>
          <Lead>
            {shirt.team && user ? (
              <Link to={`/times/${slug(shirt.team)}`}>
                <u>{shirt.team}</u>
              </Link>
            ) : (
              shirt.team
            )}
            {shirt.team && shirt.year ? ', ' : ''}
            {shirt.year}
          </Lead>
        </div>
        {shirt.status !== 'colecao' && (
          <Offer $status={shirt.status}>
            {t(`status.${shirt.status}`)}
            {shirt.status === 'venda' && shirt.price != null && `: ${formatPrice(shirt.price, locale)}`}
          </Offer>
        )}
        {shirt.reserved && <p>{t('deal.reserved')}</p>}
        {shirt.details && <Story>{shirt.details}</Story>}
        <Specs>
          {specs
            .filter(([, value]) => (Array.isArray(value) ? value.length : value))
            .map(([key, value]) => (
              <div key={key} style={{ display: 'contents' }}>
                <dt>{t(key).replace(/ \(.*\)$/, '')}</dt>
                <dd>{value}</dd>
              </div>
            ))}
        </Specs>
        <ShirtRecord shirt={shirt} onShow={shirt.model3d ? (mark) => setShow({ mark }) : undefined} />
        <Row>
          <Owner to={shirt.isMine ? '/perfil' : `/pessoas/${owner.id}`}>
            <Avatar person={owner} size={38} />
            {owner.name}
          </Owner>
          {user && <LikeButton item={shirt} />}
        </Row>
        <Row>
          {shirt.isMine ? (
            <>
              <ButtonLink to={`/camisas/${shirt.id}/editar`}>{t('common.edit')}</ButtonLink>
              <Button onClick={() => setPoster(true)}>{t('poster.open')}</Button>
              <Button onClick={() => setQr(true)}>{t('qr.open')}</Button>
              <Button $variant="danger" onClick={handleDelete} disabled={remove.isPending}>
                {t('common.delete')}
              </Button>
            </>
          ) : (
            <>
              {user && shirt.status !== 'colecao' && !shirt.reserved && (
                <ButtonLink to={`/negociar/${owner.id}?camisa=${shirt.id}`} $variant="solid">
                  {t('deal.make')}
                </ButtonLink>
              )}
              {user && (
                <ButtonLink to={`/mensagens/${owner.id}`}>
                  {t('shirtDetail.contact', { name: owner.name })}
                </ButtonLink>
              )}
              {shirt.shareable && <Button onClick={() => setPoster(true)}>{t('poster.open')}</Button>}
              <ReportButton kind="shirt" target={shirt.id} />
            </>
          )}
        </Row>
        {user ? (
          <Comments id={shirt.id} />
        ) : (
          <Invite>
            <p>{t('guest.invite', { name: owner.name })}</p>
            <ButtonLink to="/entrar" state={{ from: `/camisas/${shirt.id}` }} $variant="solid">
              {t('guest.enter')}
            </ButtonLink>
          </Invite>
        )}
        {poster && (
          <Suspense fallback={null}>
            <ShirtPoster shirt={shirt} owner={owner} onClose={() => setPoster(false)} />
          </Suspense>
        )}
        {qr && <ShirtQr shirt={shirt} onClose={() => setQr(false)} />}
      </Info>
    </Layout>
  );
}
