import { useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { friendsApi, usersApi } from "../api/endpoints";
import { queryKeys } from "./queryKeys";

/** Search needs 2+ characters, or a full-looking email address. */
export const isSearchable = (q: string) => (q.includes("@") ? q.length >= 3 : q.length >= 2);

/** Everything that depends on who my friends are. */
export function invalidateFriendData(client: QueryClient) {
  void client.invalidateQueries({ queryKey: queryKeys.friendRequests });
  void client.invalidateQueries({ queryKey: queryKeys.allUserSearches });
  void client.invalidateQueries({ queryKey: queryKeys.allUsers });
}

export function useFriendRequests() {
  return useQuery({ queryKey: queryKeys.friendRequests, queryFn: friendsApi.requests });
}

export function useUserSearch(q: string) {
  return useQuery({
    queryKey: queryKeys.userSearch(q),
    queryFn: () => usersApi.search(q),
    enabled: isSearchable(q),
    staleTime: 10_000,
  });
}

function useFriendMutation<TArg, TResult>(fn: (arg: TArg) => Promise<TResult>) {
  const client = useQueryClient();
  return useMutation({ mutationFn: fn, onSettled: () => invalidateFriendData(client) });
}

export const useSendFriendRequest = () => useFriendMutation(friendsApi.send);
export const useAcceptFriendRequest = () => useFriendMutation(friendsApi.accept);
export const useRemoveFriendRequest = () => useFriendMutation(friendsApi.removeRequest);

export function useUnfriend() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: friendsApi.unfriend,
    onSuccess: (_, userId) => {
      client.removeQueries({ queryKey: queryKeys.messages(userId) });
      client.removeQueries({ queryKey: queryKeys.user(userId) });
    },
    onSettled: () => invalidateFriendData(client),
  });
}
