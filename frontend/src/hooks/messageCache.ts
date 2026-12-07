import type { InfiniteData, QueryClient } from "@tanstack/react-query";
import type { ListUser, Message, MessagesPage, Reaction, UsersPage } from "../types";

/** Must match the server's reply preview length. */
const REPLY_PREVIEW_LENGTH = 200;
import { queryKeys } from "./queryKeys";

type MessagesData = InfiniteData<MessagesPage, unknown>;
type UsersData = InfiniteData<UsersPage, unknown>;

/** The id of the other person in a conversation, from the current user's point of view. */
export function conversationPartner(message: Message, meId: string): string {
  return message.sender === meId ? message.receiver : message.sender;
}

/** Pages are stored newest-first (page 0 = latest). */
function mapPages(data: MessagesData, fn: (messages: Message[], index: number) => Message[]): MessagesData {
  return { ...data, pages: data.pages.map((page, i) => ({ ...page, messages: fn(page.messages, i) })) };
}

export function addMessage(client: QueryClient, partnerId: string, message: Message) {
  client.setQueryData<MessagesData>(queryKeys.messages(partnerId), (data) => {
    if (!data || data.pages.length === 0) return data;
    const exists = data.pages.some((page) => page.messages.some((m) => m._id === message._id));
    if (exists) return data;
    return mapPages(data, (messages, i) => (i === 0 ? [...messages, message] : messages));
  });
}

/** Replaces an edited message and refreshes the quoted preview in replies to it. */
export function replaceMessage(client: QueryClient, partnerId: string, message: Message) {
  client.setQueryData<MessagesData>(queryKeys.messages(partnerId), (data) =>
    data
      ? mapPages(data, (messages) =>
          messages.map((m) => {
            if (m._id === message._id) return message;
            if (m.replyTo?._id === message._id && !message.isAudio) {
              return { ...m, replyTo: { ...m.replyTo, message: message.message.slice(0, REPLY_PREVIEW_LENGTH) } };
            }
            return m;
          }),
        )
      : data,
  );
}

/** Removes a message; replies to it lose their quote (as on the server). */
export function removeMessage(client: QueryClient, partnerId: string, messageId: string) {
  client.setQueryData<MessagesData>(queryKeys.messages(partnerId), (data) =>
    data
      ? mapPages(data, (messages) =>
          messages
            .filter((m) => m._id !== messageId)
            .map((m) => (m.replyTo?._id === messageId ? { ...m, replyTo: null } : m)),
        )
      : data,
  );
}

export function setReactions(client: QueryClient, partnerId: string, messageId: string, reactions: Reaction[]) {
  client.setQueryData<MessagesData>(queryKeys.messages(partnerId), (data) =>
    data ? mapPages(data, (messages) => messages.map((m) => (m._id === messageId ? { ...m, reactions } : m))) : data,
  );
}

/** My reaction set to `emoji` (or removed when null), keeping everyone else's. */
export function applyMyReaction(reactions: Reaction[], meId: string, emoji: string | null): Reaction[] {
  const others = reactions.filter((r) => r.user !== meId);
  return emoji ? [...others, { user: meId, emoji }] : others;
}

/** Reactions grouped by emoji in first-used order. */
export function groupReactions(reactions: Reaction[]): { emoji: string; users: string[] }[] {
  const groups = new Map<string, string[]>();
  for (const r of reactions) groups.set(r.emoji, [...(groups.get(r.emoji) ?? []), r.user]);
  return [...groups].map(([emoji, users]) => ({ emoji, users }));
}

export function findCachedMessage(client: QueryClient, partnerId: string, messageId: string): Message | undefined {
  const data = client.getQueryData<MessagesData>(queryKeys.messages(partnerId));
  return flattenMessages(data).find((m) => m._id === messageId);
}

/** Mark the messages I sent to `partnerId` as read by them. */
export function markSentAsRead(client: QueryClient, partnerId: string, meId: string) {
  client.setQueryData<MessagesData>(queryKeys.messages(partnerId), (data) =>
    data
      ? mapPages(data, (messages) =>
          messages.map((m) => (m.sender === meId && !m.read ? { ...m, read: true } : m)),
        )
      : data,
  );
}

/** Flatten cached pages into chronological order. */
export function flattenMessages(data: MessagesData | undefined): Message[] {
  if (!data) return [];
  return [...data.pages].reverse().flatMap((page) => page.messages);
}

export function updateListUser(client: QueryClient, userId: string, patch: (user: ListUser) => ListUser) {
  client.setQueriesData<UsersData>({ queryKey: queryKeys.allUsers }, (data) =>
    data
      ? {
          ...data,
          pages: data.pages.map((page) => ({
            ...page,
            users: page.users.map((u) => (u._id === userId ? patch(u) : u)),
          })),
        }
      : data,
  );
}
