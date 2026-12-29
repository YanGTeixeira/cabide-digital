import { useEffect, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import styled from 'styled-components';
import type { ShirtSummary } from '@/types';
import * as api from '@/utils/api';
import { useFeedback } from '@/contexts/FeedbackContext';
import { useT } from '@/contexts/LocaleContext';
import { HeartIcon } from '@/components/icons';

export const ActionButton = styled.button`
  display: inline-flex;
  align-items: center;
  gap: 7px;
  min-height: 42px;
  padding: 0 10px;
  border: 0;
  border-radius: var(--radius);
  background: none;
  color: var(--ink-2);
  font-weight: 600;
  font-variant-numeric: tabular-nums;

  &:hover {
    background: var(--surface-2);
  }
  &[aria-pressed='true'] {
    color: var(--accent-text);
    svg {
      fill: currentColor;
    }
  }
`;

export function LikeButton({ shirt }: { shirt: Pick<ShirtSummary, 'id' | 'likedByMe' | 'likeCount'> }) {
  const { t } = useT();
  const { notifyError } = useFeedback();
  const queryClient = useQueryClient();
  const [state, setState] = useState({ liked: shirt.likedByMe, count: shirt.likeCount });
  useEffect(() => setState({ liked: shirt.likedByMe, count: shirt.likeCount }), [shirt.likedByMe, shirt.likeCount]);

  const like = useMutation({
    mutationFn: (liked: boolean) => api.setLike(shirt.id, liked),
    onMutate: (liked) => {
      const previous = state;
      setState({ liked, count: state.count + (liked ? 1 : -1) });
      return previous;
    },
    onSuccess: (res) => {
      setState({ liked: res.likedByMe, count: res.likeCount });
      // marca como desatualizado sem recarregar o feed inteiro a cada curtida
      for (const queryKey of [['feed'], ['shirt', shirt.id]]) queryClient.invalidateQueries({ queryKey, refetchType: 'none' });
    },
    onError: (error, _, previous) => {
      if (previous) setState(previous);
      notifyError(error);
    },
  });

  return (
    <ActionButton
      aria-pressed={state.liked}
      aria-label={t('like.count', { n: state.count })}
      onClick={() => !like.isPending && like.mutate(!state.liked)}
    >
      <HeartIcon size={20} />
      {state.count}
    </ActionButton>
  );
}
