import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { io, type Socket } from "socket.io-client";
import { useMatch } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "react-toastify";
import i18n from "../i18n";
import { invalidateFriendData } from "../hooks/useFriends";
import { API_URL } from "../config";
import { useAuth, useCurrentUser } from "../auth/AuthContext";
import { messagesApi } from "../api/endpoints";
import {
  addMessage,
  conversationPartner,
  markSentAsRead,
  removeMessage,
  replaceMessage,
  setReactions,
  updateListUser,
} from "../hooks/messageCache";
import { queryKeys } from "../hooks/queryKeys";
import { sounds } from "../utils/sounds";
import type { FriendRequest, Message, Profile, ReactionsUpdate } from "../types";

interface SocketContextValue {
  socket: Socket | null;
  connected: boolean;
  onlineUsers: ReadonlySet<string>;
}

const SocketContext = createContext<SocketContextValue>({
  socket: null,
  connected: false,
  onlineUsers: new Set(),
});

export function SocketProvider({ children }: { children: ReactNode }) {
  const { token } = useAuth();
  const me = useCurrentUser();
  const queryClient = useQueryClient();
  const [socket, setSocket] = useState<Socket | null>(null);
  const [connected, setConnected] = useState(false);
  const [onlineUsers, setOnlineUsers] = useState<ReadonlySet<string>>(new Set());

  // The open conversation, read inside socket handlers without re-subscribing.
  const activeChatId = useMatch("/chat/:userId")?.params.userId ?? null;
  const activeChatRef = useRef(activeChatId);
  useEffect(() => {
    activeChatRef.current = activeChatId;
  }, [activeChatId]);

  useEffect(() => {
    if (!token) return;
    const s = io(API_URL, { auth: { token } });
    // Publishing the connection created for this token is the point of this effect.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSocket(s);

    s.on("connect", () => setConnected(true));
    s.on("disconnect", () => setConnected(false));

    s.on("presence:list", (ids: string[]) => setOnlineUsers(new Set(ids)));
    s.on("presence:update", ({ userId, online }: { userId: string; online: boolean }) =>
      setOnlineUsers((prev) => {
        const next = new Set(prev);
        if (online) next.add(userId);
        else next.delete(userId);
        return next;
      }),
    );

    s.on("message:new", ({ message }: { message: Message }) => {
      const partnerId = conversationPartner(message, me._id);
      addMessage(queryClient, partnerId, message);
      const incoming = message.sender !== me._id;
      const refreshList = () => void queryClient.invalidateQueries({ queryKey: queryKeys.allUsers });
      if (incoming) sounds.receiveMessage();
      if (incoming && activeChatRef.current === partnerId) {
        // Chat is open: let the server know we've seen it, then refresh the list
        // (refreshing first could fetch a stale unread count).
        void messagesApi.list(partnerId).catch(() => undefined).finally(refreshList);
        return;
      }
      if (incoming) updateListUser(queryClient, partnerId, (u) => ({ ...u, unreadCount: u.unreadCount + 1 }));
      refreshList();
    });

    s.on("message:updated", ({ message }: { message: Message }) =>
      replaceMessage(queryClient, conversationPartner(message, me._id), message),
    );

    s.on("message:deleted", (payload: { _id: string; sender: string; receiver: string }) => {
      const partnerId = payload.sender === me._id ? payload.receiver : payload.sender;
      removeMessage(queryClient, partnerId, payload._id);
    });

    s.on("message:reactions", (update: ReactionsUpdate) => {
      const partnerId = update.sender === me._id ? update.receiver : update.sender;
      setReactions(queryClient, partnerId, update._id, update.reactions);
    });

    // Friends: refresh anything that depends on who my friends are.
    s.on("friends:request", ({ request }: { request: FriendRequest }) => {
      invalidateFriendData(queryClient);
      toast.info(i18n.t("friends.receivedRequest", { name: request.user.username }));
    });
    s.on("friends:accepted", ({ user, by }: { user: Profile; by: string }) => {
      invalidateFriendData(queryClient);
      void queryClient.invalidateQueries({ queryKey: queryKeys.user(user._id) });
      if (by !== me._id) toast.success(i18n.t("friends.acceptedYours", { name: user.username }));
    });
    s.on("friends:request-removed", () => invalidateFriendData(queryClient));
    s.on("friends:removed", ({ userId }: { userId: string }) => {
      invalidateFriendData(queryClient);
      // An open chat with them refetches and shows "not friends".
      void queryClient.invalidateQueries({ queryKey: queryKeys.user(userId) });
      queryClient.removeQueries({ queryKey: queryKeys.messages(userId) });
    });

    s.on("messages:read", ({ by }: { by: string }) => markSentAsRead(queryClient, by, me._id));

    s.on("connect_error", (error) => {
      if (error.message === "Unauthorized") s.disconnect();
    });

    return () => {
      s.removeAllListeners();
      s.disconnect();
      setSocket(null);
      setConnected(false);
    };
  }, [token, me._id, queryClient]);

  const value = useMemo(() => ({ socket, connected, onlineUsers }), [socket, connected, onlineUsers]);
  return <SocketContext.Provider value={value}>{children}</SocketContext.Provider>;
}

export const useSocket = () => useContext(SocketContext);

export function useIsOnline(userId: string | undefined) {
  const { onlineUsers } = useSocket();
  return userId ? onlineUsers.has(userId) : false;
}
