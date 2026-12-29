import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { CrestInput } from '@/types';
import * as api from '@/utils/api';
import { useFeedback } from '@/contexts/FeedbackContext';

export const useCrests = (owner: string) => useQuery({ queryKey: ['crests', owner], queryFn: () => api.fetchCrests(owner), select: (d) => d.crests });

function useCrestMutation<T>(mutationFn: (input: T) => Promise<unknown>) {
  const queryClient = useQueryClient();
  const { notifyError } = useFeedback();
  return useMutation({ mutationFn, onSuccess: () => queryClient.invalidateQueries({ queryKey: ['crests'] }), onError: notifyError });
}
export const useSaveCrest = () => useCrestMutation(({ id, ...input }: CrestInput & { id?: string }) => (id ? api.updateCrest(id, input) : api.createCrest(input)));
export const useDeleteCrest = () => useCrestMutation(api.deleteCrest);
