import { useEffect } from "react";
import { useInfiniteQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { messagesApi, type SendMessageInput } from "../api/endpoints";
import { useCurrentUser } from "../auth/AuthContext";
import {
  addMessage,
  applyMyReaction,
  findCachedMessage,
  flattenMessages,
  removeMessage,
  replaceMessage,
  setReactions,
  updateListUser,
} from "./messageCache";
import { queryKeys } from "./queryKeys";

export function useConversation(partnerId: string) {
  const queryClient = useQueryClient();

  const query = useInfiniteQuery({
    queryKey: queryKeys.messages(partnerId),
    queryFn: ({ pageParam }) => messagesApi.list(partnerId, pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => (last.hasMore ? last.messages[0]?._id : undefined),
    // Socket events keep the cache fresh; refetch when re-opening only if stale.
    staleTime: 60_000,
  });

  // Opening the conversation marks it as read on the server; mirror that locally.
  useEffect(() => {
    if (query.isSuccess) updateListUser(queryClient, partnerId, (u) => ({ ...u, unreadCount: 0 }));
  }, [query.isSuccess, query.dataUpdatedAt, partnerId, queryClient]);

  return {
    messages: flattenMessages(query.data),
    isLoading: query.isPending,
    isError: query.isError,
    error: query.error,
    hasOlder: query.hasNextPage,
    loadOlder: query.fetchNextPage,
    isLoadingOlder: query.isFetchingNextPage,
    refetch: query.refetch,
  };
}

export function useSendMessage(partnerId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: SendMessageInput) => messagesApi.send(partnerId, input),
    onSuccess: (message) => {
      addMessage(queryClient, partnerId, message);
      void queryClient.invalidateQueries({ queryKey: queryKeys.allUsers });
    },
  });
}

export function useEditMessage(partnerId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, text }: { id: string; text: string }) => messagesApi.edit(id, text),
    onSuccess: (message) => replaceMessage(queryClient, partnerId, message),
  });
}

export function useDeleteMessage(partnerId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => messagesApi.remove(id),
    onSuccess: (_, id) => removeMessage(queryClient, partnerId, id),
  });
}

/** Sets my reaction (emoji) or removes it (null). Updates the UI immediately and rolls back on failure. */
export function useReactToMessage(partnerId: string) {
  const queryClient = useQueryClient();
  const me = useCurrentUser();
  return useMutation({
    mutationFn: ({ id, emoji }: { id: string; emoji: string | null }) =>
      emoji ? messagesApi.react(id, emoji) : messagesApi.unreact(id),
    onMutate: ({ id, emoji }) => {
      const previous = findCachedMessage(queryClient, partnerId, id)?.reactions;
      if (previous) setReactions(queryClient, partnerId, id, applyMyReaction(previous, me._id, emoji));
      return { previous };
    },
    onSuccess: (update) => setReactions(queryClient, partnerId, update._id, update.reactions),
    onError: (_error, { id }, context) => {
      if (context?.previous) setReactions(queryClient, partnerId, id, context.previous);
    },
  });
}
