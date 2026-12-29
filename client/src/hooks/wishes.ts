import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { Visibility, WishInput } from '@/types';
import * as api from '@/utils/api';
import { useFeedback } from '@/contexts/FeedbackContext';

export const useWishes = (owner: string, enabled = true) => useQuery({ queryKey: ['wishes', owner], queryFn: () => api.fetchWishes(owner), enabled });

/** Quem tem o que eu procuro. */
export const useWishMatches = (enabled: boolean) => useQuery({ queryKey: ['wishes', 'matches'], queryFn: api.fetchWishMatches, enabled });

function useWishMutation<T>(mutationFn: (input: T) => Promise<unknown>) {
  const queryClient = useQueryClient();
  const { notifyError } = useFeedback();
  return useMutation({ mutationFn, onSuccess: () => queryClient.invalidateQueries({ queryKey: ['wishes'] }), onError: notifyError });
}
export const useSaveWish = () => useWishMutation(({ id, ...input }: WishInput & { id?: string }) => (id ? api.updateWish(id, input) : api.createWish(input)));
export const useDeleteWish = () => useWishMutation(api.deleteWish);
export const useWishVisibility = () => useWishMutation((visibility: Visibility) => api.setWishVisibility(visibility));
