import { api } from "./client";
import { MESSAGES_PAGE_SIZE, USERS_PAGE_SIZE } from "../config";
import type {
  AuthResponse,
  FriendRequests,
  Message,
  MessagesPage,
  Profile,
  ReactionsUpdate,
  SearchResult,
  SendRequestResult,
  User,
  UsersPage,
} from "../types";

export interface RegisterInput {
  username: string;
  email: string;
  password: string;
  profilePhoto?: string;
}

export interface UpdateProfileInput {
  username?: string;
  profilePhoto?: string;
  currentPassword?: string;
  newPassword?: string;
}

export type SendMessageInput = ({ text: string } | { audio: string; duration: number }) & { replyTo?: string };

export const authApi = {
  login: (email: string, password: string) =>
    api.post<AuthResponse>("/auth/login", { email, password }).then((r) => r.data),
  register: (input: RegisterInput) =>
    api.post<AuthResponse>("/auth/register", input).then((r) => r.data),
  google: (credential: string) =>
    api
      .post<AuthResponse & { created: boolean }>("/auth/google", { credential })
      .then((r) => r.data),
  logout: () => api.post("/auth/logout").then(() => undefined),
  me: () => api.get<{ user: User }>("/auth/me").then((r) => r.data.user),
};

export const usersApi = {
  list: (page: number, search: string) =>
    api
      .get<UsersPage>("/users", { params: { page, limit: USERS_PAGE_SIZE, search: search || undefined } })
      .then((r) => r.data),
  get: (id: string) => api.get<{ user: User }>(`/users/${id}`).then((r) => r.data.user),
  /** People to add: username prefix (2+ chars) or exact email. */
  search: (q: string) => api.get<{ users: SearchResult[] }>("/users/search", { params: { q } }).then((r) => r.data.users),
  updateMe: (input: UpdateProfileInput) =>
    api.patch<{ user: User }>("/users/me", input).then((r) => r.data.user),
  deleteMe: () => api.delete("/users/me").then(() => undefined),
};

export const messagesApi = {
  list: (userId: string, before?: string) =>
    api
      .get<MessagesPage>(`/conversations/${userId}/messages`, {
        params: { before, limit: MESSAGES_PAGE_SIZE },
      })
      .then((r) => r.data),
  send: (userId: string, input: SendMessageInput) =>
    api
      .post<{ message: Message }>(`/conversations/${userId}/messages`, input)
      .then((r) => r.data.message),
  edit: (messageId: string, text: string) =>
    api.patch<{ message: Message }>(`/messages/${messageId}`, { text }).then((r) => r.data.message),
  remove: (messageId: string) => api.delete(`/messages/${messageId}`).then(() => undefined),
  react: (messageId: string, emoji: string) =>
    api.put<ReactionsUpdate>(`/messages/${messageId}/reaction`, { emoji }).then((r) => r.data),
  unreact: (messageId: string) =>
    api.delete<ReactionsUpdate>(`/messages/${messageId}/reaction`).then((r) => r.data),
};

export const friendsApi = {
  requests: () => api.get<FriendRequests>("/friends/requests").then((r) => r.data),
  /** Sends a request, or accepts theirs if they already asked me. */
  send: (userId: string) => api.post<SendRequestResult>("/friends/requests", { userId }).then((r) => r.data),
  accept: (requestId: string) =>
    api.post<{ status: "accepted"; user: Profile }>(`/friends/requests/${requestId}/accept`).then((r) => r.data),
  /** Decline (if I received it) or cancel (if I sent it). */
  removeRequest: (requestId: string) => api.delete(`/friends/requests/${requestId}`).then(() => undefined),
  unfriend: (userId: string) => api.delete(`/friends/${userId}`).then(() => undefined),
};
