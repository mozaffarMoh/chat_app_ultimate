import type { Server as HttpServer } from "node:http";
import type { CorsOptions } from "cors";
import { Server } from "socket.io";
import { areFriends, friendIds } from "./utils/friends.js";
import { authenticate } from "./utils/tokens.js";
import type { PublicUserRow } from "./utils/types.js";

/**
 * One room per user id. Tracks how many sockets (tabs) each user has open
 * for presence (shared with friends only), and exposes emit helpers to the REST layer.
 */
const onlineCounts = new Map<string, number>();
let io: Server | null = null;

interface SocketData {
  user: PublicUserRow;
  userId: string;
}

interface CallPayload {
  to?: unknown;
  type?: unknown;
  signal?: unknown;
}

export function emitToUsers(userIds: string[], event: string, payload: unknown) {
  // io.to([]) would mean "no room filter" and broadcast to everyone.
  if (userIds.length === 0) return;
  io?.to([...new Set(userIds)]).emit(event, payload);
}

export const isOnline = (userId: string) => (onlineCounts.get(userId) ?? 0) > 0;

export function attachSocket(httpServer: HttpServer, cors: CorsOptions) {
  io = new Server(httpServer, { cors, maxHttpBufferSize: 1e6 });

  io.use(async (socket, next) => {
    try {
      const { user } = await authenticate(socket.handshake.auth?.token);
      socket.data.user = user;
      socket.data.userId = user.id;
      next();
    } catch {
      next(new Error("Unauthorized"));
    }
  });

  io.on("connection", (socket) => {
    const { userId, user } = socket.data as SocketData;
    void socket.join(userId);

    const count = (onlineCounts.get(userId) ?? 0) + 1;
    onlineCounts.set(userId, count);
    void (async () => {
      const friends = await friendIds(userId);
      socket.emit("presence:list", [userId, ...friends.filter(isOnline)]);
      if (count === 1) emitToUsers(friends, "presence:update", { userId, online: true });
    })().catch((error) => console.error("presence error", error));

    const target = (data: CallPayload) => (typeof data?.to === "string" ? data.to : "");

    socket.on("call:start", async (data: CallPayload = {}) => {
      const to = target(data);
      if (!to || to === userId) return;
      // Only friends can call each other; to strangers it looks like they are unavailable.
      const allowed = await areFriends(userId, to).catch(() => false);
      if (!allowed || !isOnline(to)) {
        socket.emit("call:ended", { from: to });
        return;
      }
      io!.to(to).emit("call:incoming", {
        from: userId,
        name: user.username,
        profilePhoto: user.profilePhoto,
        type: data.type === "video" ? "video" : "audio",
        signal: data.signal,
      });
    });

    socket.on("call:answer", (data: CallPayload = {}) => {
      const to = target(data);
      if (to) io!.to(to).emit("call:accepted", { from: userId, signal: data.signal });
    });

    socket.on("call:end", (data: CallPayload = {}) => {
      const to = target(data);
      if (to) io!.to(to).emit("call:ended", { from: userId });
    });

    socket.on("disconnect", () => {
      const remaining = (onlineCounts.get(userId) ?? 1) - 1;
      if (remaining > 0) {
        onlineCounts.set(userId, remaining);
      } else {
        onlineCounts.delete(userId);
        void friendIds(userId)
          .then((friends) => emitToUsers(friends, "presence:update", { userId, online: false }))
          .catch((error) => console.error("presence error", error));
      }
    });
  });

  return io;
}

/** Force-disconnects every socket of a user (logout / account deletion). */
export function disconnectUser(userId: string) {
  io?.in(userId).disconnectSockets(true);
}

export async function closeSocket() {
  if (io) {
    await io.close();
    io = null;
  }
  onlineCounts.clear();
}
