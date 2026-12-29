import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { RoomInput, StoryInput } from '@/types';
import * as api from '@/utils/api';
import { useFeedback } from '@/contexts/FeedbackContext';

export const useRooms = (owner: string) => useQuery({ queryKey: ['rooms', owner], queryFn: () => api.fetchRooms(owner), select: (d) => d.rooms });
export const roomQuery = (id: string) => ({ queryKey: ['room', id], queryFn: () => api.fetchRoom(id) });
export const useRoom = (id: string | undefined) => useQuery({ ...roomQuery(id!), enabled: !!id });

export function useSaveRoom(id?: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: RoomInput) => (id ? api.updateRoom(id, input) : api.createRoom(input)),
    onSuccess: () => Promise.all([queryClient.invalidateQueries({ queryKey: ['rooms'] }), queryClient.invalidateQueries({ queryKey: ['room'] })]),
  });
}
/** Plaquinha, história, fotos e links de uma camisa da sala. */
export function useSaveStory(room: string, shirt: string) {
  const queryClient = useQueryClient();
  const { notifyError } = useFeedback();
  return useMutation({
    mutationFn: (input: StoryInput) => api.saveStory(room, shirt, input),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['room', room] }),
    onError: notifyError,
  });
}
export function useDeleteRoom() {
  const queryClient = useQueryClient();
  const { notifyError } = useFeedback();
  return useMutation({
    mutationFn: api.deleteRoom,
    onSuccess: (_, id) => {
      queryClient.removeQueries({ queryKey: ['room', id] });
      return queryClient.invalidateQueries({ queryKey: ['rooms'] });
    },
    onError: notifyError,
  });
}
export function useOrderRooms(owner: string) {
  const queryClient = useQueryClient();
  const { notifyError } = useFeedback();
  return useMutation({
    mutationFn: api.orderRooms,
    onSuccess: (data) => {
      queryClient.setQueryData(['rooms', owner], data);
      void queryClient.invalidateQueries({ queryKey: ['room'] }); // a porta pra próxima mudou
    },
    onError: notifyError,
  });
}
