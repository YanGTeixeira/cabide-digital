import { useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import styled from 'styled-components';
import type { Visibility, Wish } from '@/types';
import { useFeedback } from '@/contexts/FeedbackContext';
import * as api from '@/utils/api';
import { useAuth } from '@/contexts/AuthContext';
import { useT } from '@/contexts/LocaleContext';
import { useViewAs } from '@/contexts/ViewAsContext';
import { useMyShirts } from '@/hooks/shirts';
import { useTitle } from '@/hooks/useTitle';
import { useDeleteWish, useWishes, useWishMatches, useWishVisibility } from '@/hooks/wishes';
import { Button, ButtonLink, EmptyState, ErrorState, IconButton, Loading, PageHeader, Select } from '@/components/ui';
import { EditIcon, TrashIcon } from '@/components/icons';
import { Closed } from '@/components/Closed';
import { WishForm } from '@/components/WishForm';
import { WishOwners } from '@/components/WishOwners';
import { useWishName, WishTile } from '@/components/WishTile';

const Bar = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px 24px;
  margin-bottom: 28px;

  label {
    display: flex;
    align-items: center;
    gap: 10px;
    font-weight: 600;
  }
  .tools {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }
  select {
    width: auto;
  }
`;
const Rail = styled.ul`
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(200px, 1fr));
  gap: 36px 28px;
  margin: 0;
  padding: 0;
  list-style: none;

  @media (max-width: 720px) {
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
    column-gap: 16px;
  }
  .actions {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 2px;
    margin-top: 10px;
  }
`;

export function WishesPage() {
  const id = useParams().id!;
  const { user: me } = useAuth();
  const { viewAs } = useViewAs();
  const { t } = useT();
  const { wishName } = useWishName();
  const { confirm, notify } = useFeedback();
  const own = id === me?.id && !viewAs;
  const query = useWishes(id);
  const shirts = useMyShirts(own); // o formulário já abre com o time de sempre
  const matches = useWishMatches(own);
  const remove = useDeleteWish();
  const visibility = useWishVisibility();
  // a linha do tempo manda pra cá com o time e o ano escolhidos
  const [params, setParams] = useSearchParams();
  const start = params.has('ano') ? { year: Number(params.get('ano')) || null, ...(params.get('time') && { team: params.get('time')! }) } : undefined;
  const [open, setOpen] = useState<Wish | 'new' | null>(start ? 'new' : null);
  useTitle(t('wishes.title'));
  if (!me && query.error instanceof api.ApiError && query.error.status === 404) return <Closed />;
  if (query.isError) return <ErrorState error={query.error} onRetry={query.refetch} />;
  if (!query.data || (own && shirts.isPending)) return <Loading />;
  const { wishes, owner } = query.data;

  const show = (what: Wish | 'new') => {
    setOpen(what);
    window.scrollTo({ top: 0 });
  };
  const reply = (w: Wish) => `/mensagens/${id}?texto=${encodeURIComponent(t('wishes.haveText', { name: [w.team, w.type !== 'Outros' && t(`type.${w.type}` as 'type.Outros').toLocaleLowerCase(), w.year].filter(Boolean).join(' ') }))}`;
  async function handleShare() {
    const url = `${window.location.origin}/pessoas/${id}/procuradas`;
    try {
      if (navigator.share && matchMedia('(pointer: coarse)').matches) await navigator.share({ title: t('wishes.title'), url });
      else {
        await navigator.clipboard.writeText(url);
        notify(t('qr.linkCopied'));
      }
    } catch (e) {
      if (!(e instanceof DOMException && e.name === 'AbortError')) notify(url); // sem permissão para copiar: mostra o endereço
    }
  }
  const close = () => {
    setOpen(null);
    if (params.size) setParams({}, { replace: true });
  };
  async function handleRemove(wish: Wish) {
    if (!(await confirm({ message: t('wishes.confirmRemove', { name: wishName(wish) }), confirmLabel: t('common.remove') }))) return;
    remove.mutate(wish.id, { onSuccess: () => notify(t('wishes.removed')) });
  }

  return (
    <>
      <PageHeader>
        <h1>{t('wishes.title')}</h1>
        <p>
          {me ? (
            <Link to={`/pessoas/${id}`}>
              <u>{t('sponsors.of', { name: owner.name })}</u>
            </Link>
          ) : (
            t('wishes.guestIntro', { name: owner.name })
          )}
        </p>
      </PageHeader>
      {own && !open && (
        <Bar>
          <div className="tools">
            <Button $variant="solid" onClick={() => show('new')}>
              {t('wishes.add')}
            </Button>
            {wishes.length > 0 && query.data.visibility === 'public' && <Button onClick={handleShare}>{t('wishes.share')}</Button>}
          </div>
          <label>
            {t('visibility.label')}
            <Select value={query.data.visibility ?? 'public'} disabled={visibility.isPending} onChange={(e) => visibility.mutate(e.target.value as Visibility)}>
              {(['public', 'friends', 'private'] as const).map((v) => (
                <option key={v} value={v}>
                  {t(`visibility.${v}`)}
                </option>
              ))}
            </Select>
          </label>
        </Bar>
      )}
      {own && open && <WishForm key={open === 'new' ? 'new' : open.id} wish={open === 'new' ? undefined : open} start={start} onDone={close} />}
      {wishes.length ? (
        <Rail>
          {wishes.map((w) => (
            <li key={w.id}>
              <WishTile wish={w}>
                {own && matches.data && <WishOwners match={matches.data.matches[w.id]} />}
                {own ? (
                  <div className="actions">
                    <ButtonLink to={`/camisas/nova?desejo=${w.id}`}>{t('wishes.got')}</ButtonLink>
                    <IconButton aria-label={`${t('common.edit')}: ${wishName(w)}`} onClick={() => show(w)}>
                      <EditIcon size={18} />
                    </IconButton>
                    <IconButton aria-label={`${t('common.remove')}: ${wishName(w)}`} disabled={remove.isPending} onClick={() => handleRemove(w)}>
                      <TrashIcon size={18} />
                    </IconButton>
                  </div>
                ) : (
                  !viewAs && (
                    <div className="actions">
                      {me ? (
                        <ButtonLink to={reply(w)}>{t('wishes.have')}</ButtonLink>
                      ) : (
                        <ButtonLink to="/entrar" state={{ from: reply(w) }}>
                          {t('wishes.have')}
                        </ButtonLink>
                      )}
                    </div>
                  )
                )}
              </WishTile>
            </li>
          ))}
        </Rail>
      ) : (
        !open && <EmptyState>{t(own ? 'wishes.emptyOwn' : 'wishes.empty')}</EmptyState>
      )}
    </>
  );
}
