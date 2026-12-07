import { describe, expect, it } from "vitest";
import { QueryClient } from "@tanstack/react-query";
import type { Message, MessagesPage, UsersPage } from "../types";
import {
  addMessage,
  applyMyReaction,
  conversationPartner,
  flattenMessages,
  groupReactions,
  markSentAsRead,
  removeMessage,
  replaceMessage,
  setReactions,
  updateListUser,
} from "./messageCache";
import { queryKeys } from "./queryKeys";

const ME = "me";
const BOB = "bob";

const msg = (id: string, sender = BOB, receiver = ME, extra: Partial<Message> = {}): Message => ({
  _id: id,
  sender,
  receiver,
  message: `text ${id}`,
  isAudio: false,
  duration: 0,
  timestamp: new Date().toISOString(),
  editedAt: null,
  read: false,
  replyTo: null,
  reactions: [],
  ...extra,
});

function seed(client: QueryClient) {
  // page 0 is the newest page; page 1 holds older messages
  client.setQueryData(queryKeys.messages(BOB), {
    pages: [
      { messages: [msg("3"), msg("4", ME, BOB)], hasMore: true },
      { messages: [msg("1"), msg("2", ME, BOB)], hasMore: false },
    ] satisfies MessagesPage[],
    pageParams: [undefined, "3"],
  });
}

const ids = (client: QueryClient) => flattenMessages(client.getQueryData(queryKeys.messages(BOB))).map((m) => m._id);

describe("message cache", () => {
  it("flattens pages chronologically", () => {
    const client = new QueryClient();
    seed(client);
    expect(ids(client)).toEqual(["1", "2", "3", "4"]);
  });

  it("appends new messages once (socket + HTTP response dedupe)", () => {
    const client = new QueryClient();
    seed(client);
    addMessage(client, BOB, msg("5"));
    addMessage(client, BOB, msg("5"));
    expect(ids(client)).toEqual(["1", "2", "3", "4", "5"]);
  });

  it("does nothing when the conversation was never loaded", () => {
    const client = new QueryClient();
    addMessage(client, BOB, msg("5"));
    expect(client.getQueryData(queryKeys.messages(BOB))).toBeUndefined();
  });

  it("replaces and removes messages in any page", () => {
    const client = new QueryClient();
    seed(client);
    replaceMessage(client, BOB, msg("1", BOB, ME, { message: "edited", editedAt: "x" }));
    removeMessage(client, BOB, "3");
    const all = flattenMessages(client.getQueryData(queryKeys.messages(BOB)));
    expect(all.map((m) => m._id)).toEqual(["1", "2", "4"]);
    expect(all[0].message).toBe("edited");
  });

  it("marks only my sent messages as read", () => {
    const client = new QueryClient();
    seed(client);
    markSentAsRead(client, BOB, ME);
    const all = flattenMessages(client.getQueryData(queryKeys.messages(BOB)));
    expect(all.filter((m) => m.read).map((m) => m._id)).toEqual(["2", "4"]);
  });

  it("resolves the conversation partner", () => {
    expect(conversationPartner(msg("1", ME, BOB), ME)).toBe(BOB);
    expect(conversationPartner(msg("1", BOB, ME), ME)).toBe(BOB);
    expect(conversationPartner(msg("1", ME, ME), ME)).toBe(ME);
  });

  it("patches a user across all cached user lists", () => {
    const client = new QueryClient();
    const page: UsersPage = {
      users: [{ _id: BOB, username: "Bob", email: "b@x.io", profilePhoto: "", isGoogle: false, unreadCount: 2, lastMessageAt: null }],
      total: 1,
      page: 1,
      hasMore: false,
    };
    client.setQueryData(queryKeys.users(""), { pages: [page], pageParams: [1] });
    client.setQueryData(queryKeys.users("b"), { pages: [page], pageParams: [1] });
    updateListUser(client, BOB, (u) => ({ ...u, unreadCount: 0 }));
    for (const search of ["", "b"]) {
      const data = client.getQueryData<{ pages: UsersPage[] }>(queryKeys.users(search));
      expect(data?.pages[0].users[0].unreadCount).toBe(0);
    }
  });
});

describe("replies and reactions in the cache", () => {
  const all = (client: QueryClient) => flattenMessages(client.getQueryData(queryKeys.messages(BOB)));

  function seedWithReply(client: QueryClient) {
    client.setQueryData(queryKeys.messages(BOB), {
      pages: [
        {
          messages: [
            msg("1"),
            msg("2", ME, BOB, { replyTo: { _id: "1", sender: BOB, message: "text 1", isAudio: false } }),
          ],
          hasMore: false,
        },
      ] satisfies MessagesPage[],
      pageParams: [undefined],
    });
  }

  it("editing the original refreshes the quote in replies", () => {
    const client = new QueryClient();
    seedWithReply(client);
    replaceMessage(client, BOB, msg("1", BOB, ME, { message: "y".repeat(300), editedAt: "x" }));
    expect(all(client)[1].replyTo?.message).toBe("y".repeat(200));
  });

  it("deleting the original clears the quote but keeps the reply", () => {
    const client = new QueryClient();
    seedWithReply(client);
    removeMessage(client, BOB, "1");
    expect(all(client).map((m) => [m._id, m.replyTo])).toEqual([["2", null]]);
  });

  it("sets reactions on one message", () => {
    const client = new QueryClient();
    seedWithReply(client);
    setReactions(client, BOB, "1", [{ user: ME, emoji: "👍" }]);
    expect(all(client).map((m) => m.reactions)).toEqual([[{ user: ME, emoji: "👍" }], []]);
  });

  it("applies my reaction without touching others'", () => {
    const start = [{ user: BOB, emoji: "😂" }, { user: ME, emoji: "👍" }];
    expect(applyMyReaction(start, ME, "❤️")).toEqual([{ user: BOB, emoji: "😂" }, { user: ME, emoji: "❤️" }]);
    expect(applyMyReaction(start, ME, null)).toEqual([{ user: BOB, emoji: "😂" }]);
  });

  it("groups reactions by emoji in first-used order", () => {
    expect(groupReactions([{ user: BOB, emoji: "👍" }, { user: "c", emoji: "❤️" }, { user: ME, emoji: "👍" }])).toEqual([
      { emoji: "👍", users: [BOB, ME] },
      { emoji: "❤️", users: ["c"] },
    ]);
  });
});
