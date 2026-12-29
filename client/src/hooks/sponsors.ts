import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { StoryInput } from '@/types';
import * as api from '@/utils/api';
import { useFeedback } from '@/contexts/FeedbackContext';

// a mesma raiz nas duas: salvar uma camisa ou uma história atualiza a lista e as páginas
export const useSponsors = (owner: string) => useQuery({ queryKey: ['sponsors', owner], queryFn: () => api.fetchSponsors(owner), select: (d) => d.sponsors });
export const useSponsor = (owner: string, slug: string) => useQuery({ queryKey: ['sponsors', owner, slug], queryFn: () => api.fetchSponsor(owner, slug) });

export function useSaveSponsor() {
  const queryClient = useQueryClient();
  const { notifyError } = useFeedback();
  return useMutation({
    mutationFn: ({ slug, ...input }: { slug: string; name: string } & Partial<StoryInput>) => api.saveSponsor(slug, input),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['sponsors'] }),
    onError: notifyError,
  });
}
export function useDeleteSponsor() {
  const { notifyError } = useFeedback();
  return useMutation({ mutationFn: api.deleteSponsor, onError: notifyError });
}
