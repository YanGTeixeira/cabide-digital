import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as api from '@/utils/api';
import { useFeedback } from '@/contexts/FeedbackContext';

export const useTeams = () => useQuery({ queryKey: ['teams'], queryFn: api.fetchTeams, select: (d) => d.teams });
export const useTeam = (slug: string) => useQuery({ queryKey: ['teams', slug], queryFn: () => api.fetchTeam(slug) });
export const useCrests = (teams: string[]) => {
  const key = [...new Set(teams)].filter(Boolean).sort().join(',');
  return useQuery({ queryKey: ['teams', 'crests', key], queryFn: () => api.fetchCrests(key), select: (d) => d.crests, enabled: !!key });
};
export const useProposals = () => useQuery({ queryKey: ['proposals'], queryFn: api.fetchProposals });

function useHistoryMutation<T, R>(mutationFn: (input: T) => Promise<R>) {
  const queryClient = useQueryClient();
  const { notifyError } = useFeedback();
  return useMutation({
    mutationFn,
    // a resposta pode chegar tarde: quem já foi atendido some da lista de qualquer jeito
    onSettled: () => Promise.all([['teams'], ['proposals']].map((queryKey) => queryClient.invalidateQueries({ queryKey }))),
    onError: notifyError,
  });
}
export const useTellHistory = () => useHistoryMutation(api.tellHistory);
export const useApprove = () => useHistoryMutation(api.approveHistory);
export const useRefuse = () => useHistoryMutation(({ id, reason }: { id: string; reason: string }) => api.refuseHistory(id, reason));
export const useDeleteHistory = () => useHistoryMutation(api.deleteHistory);
