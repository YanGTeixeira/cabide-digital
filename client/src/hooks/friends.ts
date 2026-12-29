import { useMutation, useQueryClient } from '@tanstack/react-query';
import * as api from '@/utils/api';
import { useFeedback } from '@/contexts/FeedbackContext';

/** Adicionar/aceitar (`true`) ou cancelar/recusar/desfazer (`false`). */
export function useSetFriend() {
  const queryClient = useQueryClient();
  const { notifyError } = useFeedback();
  return useMutation({
    mutationFn: ({ id, friend }: { id: string; friend: boolean }) => (friend ? api.addFriend(id) : api.removeFriend(id)),
    // a amizade muda o que cada um enxerga
    onSuccess: () => Promise.all([['friends'], ['user'], ['userShirts'], ['sponsors'], ['wishes'], ['feed'], ['posts']].map((queryKey) => queryClient.invalidateQueries({ queryKey }))),
    onError: notifyError,
  });
}

/** Bloquear muda tudo que um vê do outro, então a tela inteira se refaz. */
export function useSetBlock() {
  const queryClient = useQueryClient();
  const { notifyError } = useFeedback();
  return useMutation({
    mutationFn: ({ id, block }: { id: string; block: boolean }) => (block ? api.blockPerson(id) : api.unblockPerson(id)),
    onSuccess: () => queryClient.invalidateQueries(),
    onError: notifyError,
  });
}
