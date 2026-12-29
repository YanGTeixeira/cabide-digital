import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ShirtInput, ShirtSummary } from '@/types';
import * as api from '@/utils/api';
import { useFeedback } from '@/contexts/FeedbackContext';

export const useMyShirts = () => useQuery({ queryKey: ['shirts'], queryFn: api.fetchShirts, select: (d) => d.shirts });
export const useShirt = (id: string | undefined) =>
  useQuery({ queryKey: ['shirt', id], queryFn: () => api.fetchShirt(id!), enabled: !!id });

/** Depois de mudar uma camisa, tudo que a mostra fica desatualizado. */
function useRefreshShirts() {
  const queryClient = useQueryClient();
  return (id?: string) =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: ['shirts'] }),
      queryClient.invalidateQueries({ queryKey: ['feed'] }),
      queryClient.invalidateQueries({ queryKey: ['userShirts'] }),
      id && queryClient.invalidateQueries({ queryKey: ['shirt', id] }),
    ]);
}

export function useSaveShirt(id?: string) {
  const refresh = useRefreshShirts();
  return useMutation({
    mutationFn: (input: ShirtInput) => (id ? api.updateShirt(id, input) : api.createShirt(input)),
    onSuccess: () => refresh(id),
  });
}

export function useDeleteShirt() {
  const queryClient = useQueryClient();
  const refresh = useRefreshShirts();
  const { notifyError } = useFeedback();
  return useMutation({
    mutationFn: api.deleteShirt,
    onSuccess: (_, id) => {
      queryClient.removeQueries({ queryKey: ['shirt', id] });
      return refresh();
    },
    onError: notifyError,
  });
}

type ShirtList = { shirts: ShirtSummary[] };

export function useFavorite() {
  const queryClient = useQueryClient();
  const { notifyError } = useFeedback();
  const apply = (id: string, favorite: boolean) =>
    queryClient.setQueryData<ShirtList>(
      ['shirts'],
      (old) => old && { shirts: old.shirts.map((s) => (s.id === id ? { ...s, favorite } : s)) }
    );
  return useMutation({
    mutationFn: ({ id, favorite }: { id: string; favorite: boolean }) => api.setFavorite(id, favorite),
    onMutate: ({ id, favorite }) => apply(id, favorite),
    onSuccess: (_, { id }) => queryClient.invalidateQueries({ queryKey: ['shirt', id] }),
    onError: (error, { id, favorite }) => {
      apply(id, !favorite);
      notifyError(error);
    },
  });
}
