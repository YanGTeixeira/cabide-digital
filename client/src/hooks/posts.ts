import { useMutation, useQueryClient } from '@tanstack/react-query';
import * as api from '@/utils/api';
import { useFeedback } from '@/contexts/FeedbackContext';

function useRefreshPosts() {
  const queryClient = useQueryClient();
  return () => Promise.all([['feed'], ['posts'], ['user']].map((queryKey) => queryClient.invalidateQueries({ queryKey })));
}

export function useCreatePost() {
  const refresh = useRefreshPosts();
  const { notifyError } = useFeedback();
  return useMutation({ mutationFn: api.createPost, onSuccess: refresh, onError: notifyError });
}

export function useDeletePost() {
  const refresh = useRefreshPosts();
  const { notifyError } = useFeedback();
  return useMutation({ mutationFn: api.deletePost, onSuccess: refresh, onError: notifyError });
}
