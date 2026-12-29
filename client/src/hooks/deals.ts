import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { Deal } from '@/types';
import * as api from '@/utils/api';
import { useFeedback } from '@/contexts/FeedbackContext';

export const useDeal = (id: string | undefined) => useQuery({ queryKey: ['deal', id], queryFn: () => api.fetchDeal(id!), select: (d) => d.deal, enabled: !!id, refetchInterval: 15_000 });
export const useDeals = (person?: string) => useQuery({ queryKey: ['deals', person ?? 'all'], queryFn: () => api.fetchDeals(person), select: (d) => d.deals, refetchInterval: 30_000 });

export function useDealMutation<T>(mutationFn: (input: T) => Promise<{ deal: Deal }>) {
  const queryClient = useQueryClient();
  const { notifyError } = useFeedback();
  return useMutation({
    mutationFn,
    onSuccess: (data) => {
      queryClient.setQueryData(['deal', data.deal.id], data);
      // no fim, as camisas mudam de coleção
      for (const key of ['deals', 'dealCount', 'shirts', 'shirt', 'userShirts', 'rooms']) void queryClient.invalidateQueries({ queryKey: [key] });
    },
    onError: (error) => {
      notifyError(error);
      void queryClient.invalidateQueries({ queryKey: ['deal'] });
    },
  });
}
