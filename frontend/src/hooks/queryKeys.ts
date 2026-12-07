export const queryKeys = {
  users: (search: string) => ["users", search] as const,
  allUsers: ["users"] as const,
  user: (id: string) => ["user", id] as const,
  messages: (userId: string) => ["messages", userId] as const,
  friendRequests: ["friendRequests"] as const,
  userSearch: (q: string) => ["userSearch", q] as const,
  allUserSearches: ["userSearch"] as const,
};
