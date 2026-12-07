import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { usersApi } from "../api/endpoints";
import { queryKeys } from "./queryKeys";

export function useUsers(search: string) {
  return useInfiniteQuery({
    queryKey: queryKeys.users(search),
    queryFn: ({ pageParam }) => usersApi.list(pageParam, search),
    initialPageParam: 1,
    getNextPageParam: (last) => (last.hasMore ? last.page + 1 : undefined),
    select: (data) => ({ users: data.pages.flatMap((p) => p.users), total: data.pages[0]?.total ?? 0 }),
  });
}

export function useUser(id: string | undefined) {
  return useQuery({
    queryKey: queryKeys.user(id ?? ""),
    queryFn: () => usersApi.get(id!),
    enabled: Boolean(id),
  });
}
