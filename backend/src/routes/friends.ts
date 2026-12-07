import { Router, type Request } from "express";
import { rateLimit } from "express-rate-limit";
import { config } from "../config.js";
import { db } from "../db.js";
import { Prisma, type Friendship } from "../generated/prisma/client.js";
import { requireAuth } from "../middleware/auth.js";
import { emitToUsers, isOnline } from "../socket.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { findFriendship, pairKey } from "../utils/friends.js";
import { HttpError } from "../utils/HttpError.js";
import { profileSelect, toProfile, type Profile } from "../utils/serializers.js";
import { validateId } from "../utils/validation.js";

export const friendsRouter = Router();
friendsRouter.use(requireAuth);

const requestLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 60,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  keyGenerator: (req) => req.auth.userId,
  skip: () => config.isTest,
  message: { message: "Too many friend requests, please try again later" },
});

/** A pending request as seen by one side: `user` is the other person. */
interface PublicRequest {
  _id: string;
  user: Profile;
  createdAt: Date;
}

const toRequest = (row: Friendship, user: Profile): PublicRequest => ({ _id: row.id, user, createdAt: row.createdAt });

async function loadProfile(id: string) {
  const user = await db().user.findUnique({ where: { id }, select: profileSelect });
  if (!user) throw new HttpError(404, "User not found");
  return toProfile(user);
}

/** Tells both people they are now friends, and shares their online status with each other. */
async function announceAccepted(row: Friendship) {
  const [requester, addressee] = await Promise.all([loadProfile(row.requesterId), loadProfile(row.addresseeId)]);
  emitToUsers([row.requesterId], "friends:accepted", { user: addressee, by: row.addresseeId });
  emitToUsers([row.addresseeId], "friends:accepted", { user: requester, by: row.addresseeId });
  emitToUsers([row.requesterId], "presence:update", { userId: row.addresseeId, online: isOnline(row.addresseeId) });
  emitToUsers([row.addresseeId], "presence:update", { userId: row.requesterId, online: isOnline(row.requesterId) });
  return { requester, addressee };
}

async function accept(row: Friendship) {
  const updated = await db().friendship.update({
    where: { id: row.id },
    data: { status: "ACCEPTED", respondedAt: new Date() },
  });
  const { requester, addressee } = await announceAccepted(updated);
  return { requester, addressee };
}

async function findPendingRequest(req: Request) {
  const id = validateId(req.params.id, "request id");
  const row = await db().friendship.findUnique({ where: { id } });
  const me = req.auth.userId;
  if (!row || row.status !== "PENDING" || (row.requesterId !== me && row.addresseeId !== me)) {
    throw new HttpError(404, "Friend request not found");
  }
  return row;
}

/** GET /friends/requests — pending requests I received and sent, newest first. */
friendsRouter.get(
  "/requests",
  asyncHandler(async (req, res) => {
    const me = req.auth.userId;
    const rows = await db().friendship.findMany({
      where: { status: "PENDING", OR: [{ requesterId: me }, { addresseeId: me }] },
      orderBy: { createdAt: "desc" },
      include: { requester: { select: profileSelect }, addressee: { select: profileSelect } },
    });
    res.json({
      incoming: rows.filter((r) => r.addresseeId === me).map((r) => toRequest(r, toProfile(r.requester))),
      outgoing: rows.filter((r) => r.requesterId === me).map((r) => toRequest(r, toProfile(r.addressee))),
    });
  }),
);

/**
 * POST /friends/requests {userId} — sends a request. If that person already sent me one,
 * this accepts it instead. Sending again while pending is a no-op.
 */
friendsRouter.post(
  "/requests",
  requestLimiter,
  asyncHandler(async (req, res) => {
    const me = req.auth.userId;
    const other = validateId(req.body?.userId, "userId");
    if (other === me) throw new HttpError(400, "You cannot add yourself");
    const target = await loadProfile(other);

    const existing = await findFriendship(me, other);
    if (existing?.status === "ACCEPTED") throw new HttpError(409, "You are already friends");
    if (existing && existing.requesterId === other) {
      await accept(existing);
      return res.json({ status: "accepted", user: target });
    }
    if (existing) return res.json({ status: "pending", request: toRequest(existing, target) });

    let row: Friendship;
    try {
      row = await db().friendship.create({ data: { requesterId: me, addresseeId: other, ...pairKey(me, other) } });
    } catch (error) {
      // Both sent a request at the same moment: the other one won; ask the client to refresh.
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        throw new HttpError(409, "A friend request between you already exists");
      }
      throw error;
    }
    emitToUsers([other], "friends:request", { request: toRequest(row, await loadProfile(me)) });
    res.status(201).json({ status: "pending", request: toRequest(row, target) });
  }),
);

/** POST /friends/requests/:id/accept — only the person who received the request. */
friendsRouter.post(
  "/requests/:id/accept",
  asyncHandler(async (req, res) => {
    const row = await findPendingRequest(req);
    if (row.addresseeId !== req.auth.userId) throw new HttpError(404, "Friend request not found");
    const { requester } = await accept(row);
    res.json({ status: "accepted", user: requester });
  }),
);

/** DELETE /friends/requests/:id — decline (receiver) or cancel (sender). */
friendsRouter.delete(
  "/requests/:id",
  asyncHandler(async (req, res) => {
    const row = await findPendingRequest(req);
    await db().friendship.delete({ where: { id: row.id } });
    emitToUsers([row.requesterId, row.addresseeId], "friends:request-removed", { _id: row.id });
    res.status(204).end();
  }),
);

/** DELETE /friends/:userId — unfriend. Messages are kept and reappear if you become friends again. */
friendsRouter.delete(
  "/:userId",
  asyncHandler(async (req, res) => {
    const me = req.auth.userId;
    const other = validateId(req.params.userId, "user id");
    const row = await findFriendship(me, other);
    if (!row || row.status !== "ACCEPTED") throw new HttpError(404, "You are not friends with this user");
    await db().friendship.delete({ where: { id: row.id } });
    emitToUsers([me], "friends:removed", { userId: other });
    emitToUsers([other], "friends:removed", { userId: me });
    res.status(204).end();
  }),
);
