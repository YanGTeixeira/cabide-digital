import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { Shirt, ShirtInput, ShirtSummary } from '@/types';
import * as api from '@/utils/api';
import { useFeedback } from '@/contexts/FeedbackContext';

export const useMyShirts = (enabled = true) => useQuery({ queryKey: ['shirts'], queryFn: api.fetchShirts, select: (d) => d.shirts, enabled });
export const useShirt = (id: string | undefined) =>
  useQuery({
    queryKey: ['shirt', id],
    queryFn: () => api.fetchShirt(id!),
    enabled: !!id,
    // enquanto o 3D está sendo gerado, espera por ele
    refetchInterval: (query) => (isBuilding(query.state.data?.shirt) ? 4000 : false),
  });

export const isBuilding = (shirt: Shirt | undefined) => shirt?.model3dStatus === 'queued' || shirt?.model3dStatus === 'working';

/** Pede o 3D de novo ou manda a gola ajustada; nos dois casos a camisa volta para a fila. */
export function useRebuildModel3d(id: string) {
  const queryClient = useQueryClient();
  const { notifyError } = useFeedback();
  return useMutation({
    mutationFn: (necks?: Parameters<typeof api.saveNeck>[1]) => (necks ? api.saveNeck(id, necks) : api.rebuildModel3d(id)),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['shirt', id] }),
    onError: notifyError,
  });
}

/** Depois de mudar uma camisa, tudo que a mostra fica desatualizado. */
function useRefreshShirts() {
  const queryClient = useQueryClient();
  return (id?: string) =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: ['shirts'] }),
      queryClient.invalidateQueries({ queryKey: ['feed'] }),
      queryClient.invalidateQueries({ queryKey: ['userShirts'] }),
      queryClient.invalidateQueries({ queryKey: ['match'] }),
      queryClient.invalidateQueries({ queryKey: ['player'] }),
      queryClient.invalidateQueries({ queryKey: ['rooms'] }),
      queryClient.invalidateQueries({ queryKey: ['sponsors'] }),
      queryClient.invalidateQueries({ queryKey: ['room'] }),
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

/** Muda só os pontos ou as assinaturas, sem abrir o formulário. */
export function usePatchShirt(id: string) {
  const refresh = useRefreshShirts();
  const { notifyError } = useFeedback();
  return useMutation({
    mutationFn: (patch: Parameters<typeof api.patchShirt>[1]) => api.patchShirt(id, patch),
    onSuccess: () => refresh(id),
    onError: notifyError,
  });
}

/** Um valor só pra todas as camisas da conta. */
export function useShareAll() {
  const queryClient = useQueryClient();
  const { notifyError } = useFeedback();
  return useMutation({
    mutationFn: api.shareAllShirts,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['shirt'] }),
    onError: notifyError,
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
