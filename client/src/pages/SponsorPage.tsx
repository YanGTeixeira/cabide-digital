import { useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import styled from 'styled-components';
import type { StoryInput } from '@/types';
import { useFeedback } from '@/contexts/FeedbackContext';
import { useT } from '@/contexts/LocaleContext';
import { useDeleteSponsor, useSaveSponsor, useSponsor } from '@/hooks/sponsors';
import { useTitle } from '@/hooks/useTitle';
import { Button, ErrorState, Loading } from '@/components/ui';
import { ShirtRail } from '@/components/ShirtRail';
import { StoryEditor } from '@/components/StoryEditor';
import { StoryMedia } from '@/components/StoryMedia';

const Page = styled.article`
  > header {
    display: grid;
    gap: 6px;
    margin-bottom: 28px;
  }
  h1 {
    font-size: clamp(2.25rem, 1.4rem + 4.5vw, 4.25rem);
    line-height: 1.02;
    overflow-wrap: anywhere;
  }
  a u:hover {
    text-decoration-thickness: 2px;
  }
  .quiet {
    margin: 0;
    color: var(--ink-2);
  }
`;
const Body = styled.div`
  display: grid;
  justify-items: start;
  gap: 20px;
  max-width: 680px;

  > * {
    width: 100%;
  }
  > button,
  > div > button {
    width: auto;
    justify-self: start;
  }
  p {
    margin: 0;
    overflow-wrap: anywhere;
    white-space: pre-line;
  }
  .lead {
    font-size: var(--text-lg);
    line-height: 1.45;
  }
  .story {
    line-height: 1.65;
  }
  h3 {
    margin: 0;
    font-size: var(--text-lg);
  }
`;
const Actions = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
`;
const Shirts = styled.section`
  margin-top: 48px;

  h2 {
    margin-bottom: 20px;
  }
`;

function SponsorStory({ owner: ownerId, slug }: { owner: string; slug: string }) {
  const { t } = useT();
  const { confirm, notify } = useFeedback();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const query = useSponsor(ownerId, slug);
  const save = useSaveSponsor();
  const remove = useDeleteSponsor();
  // quem acabou de cadastrar já cai escrevendo
  const [editing, setEditing] = useState(!!(useLocation().state as { edit?: boolean } | null)?.edit);
  useTitle(query.data?.sponsor.name);
  if (query.isPending) return <Loading />;
  if (query.isError) return <ErrorState error={query.error} onRetry={query.refetch} />;
  const { sponsor, owner, shirts } = query.data;
  const list = `/pessoas/${owner.id}/patrocinadores`;
  const years = shirts.flatMap((s) => s.year ?? []);
  const told = sponsor.text || sponsor.story || sponsor.media.length > 0;

  async function handleRemove() {
    if (!(await confirm({ message: t('sponsors.confirmRemove'), confirmLabel: t('common.delete') }))) return;
    remove.mutate(slug, {
      onSuccess: () => {
        notify(t('sponsors.removed'));
        // sem camisa, a página deixa de existir: sai antes de ela tentar se atualizar
        if (!shirts.length) navigate(list, { replace: true });
        void queryClient.invalidateQueries({ queryKey: ['sponsors', ownerId], exact: !shirts.length });
      },
    });
  }

  return (
    <Page>
      <header>
        <Link to={list}>
          <u>{t('record.sponsors')}</u>
        </Link>
        <h1>{sponsor.name}</h1>
        <p className="quiet">{[t('sponsors.of', { name: owner.name }), [...new Set([years[0], years[years.length - 1]])].filter(Boolean).join('–')].filter(Boolean).join(', ')}</p>
      </header>
      {editing && sponsor.isMine ? (
        <Body>
          <StoryEditor
            initial={sponsor}
            save={{ isPending: save.isPending, mutateAsync: (input: StoryInput) => save.mutateAsync({ slug, name: sponsor.name, ...input }) }}
            about="sponsors"
            onDone={() => setEditing(false)}
          />
        </Body>
      ) : (
        <Body>
          {sponsor.text && <p className="lead">{sponsor.text}</p>}
          {sponsor.story && <p className="story">{sponsor.story}</p>}
          {sponsor.media.length > 0 && <StoryMedia media={sponsor.media} />}
          {sponsor.isMine && !told && <p className="quiet">{t('sponsors.blank')}</p>}
          {sponsor.isMine && (
            <Actions>
              <Button $variant={told ? undefined : 'solid'} onClick={() => setEditing(true)}>
                {t(told ? 'story.edit' : 'story.add')}
              </Button>
              {sponsor.saved && (
                <Button $variant="quiet" onClick={handleRemove} disabled={remove.isPending}>
                  {t('sponsors.remove')}
                </Button>
              )}
            </Actions>
          )}
        </Body>
      )}
      <Shirts>
        {shirts.length > 0 ? (
          <>
            <h2>{t('sponsors.shirts', { name: sponsor.name })}</h2>
            <ShirtRail shirts={shirts} />
          </>
        ) : (
          <p className="quiet">{t('sponsors.noShirts')}</p>
        )}
      </Shirts>
    </Page>
  );
}

export function SponsorPage() {
  const { id, slug } = useParams();
  return <SponsorStory key={`${id}/${slug}`} owner={id!} slug={slug!} />;
}
