import { Router } from "express";
import bcrypt from "bcryptjs";
import { db } from "../db.js";
import { Prisma } from "../generated/prisma/client.js";
import { requireAuth } from "../middleware/auth.js";
import { disconnectUser, emitToUsers } from "../socket.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { HttpError } from "../utils/HttpError.js";
import { areFriends, friendIds, pairKey } from "../utils/friends.js";
import { profileSelect, publicUserSelect, toProfile, toPublicUser } from "../utils/serializers.js";
import { revokeToken } from "../utils/tokens.js";
import {
  escapeLike,
  parsePositiveInt,
  validateId,
  validatePassword,
  validateProfilePhoto,
  validateUsername,
} from "../utils/validation.js";

export const usersRouter = Router();
usersRouter.use(requireAuth);

interface ListUserRow {
  id: string;
  username: string;
  email: string;
  profile_photo: string;
  is_google: boolean;
  last_message_at: Date | null;
  unread_count: number;
}

/**
 * GET /users — my friends, with my unread count and last-message time per friend.
 * Sorted by most recent conversation first, then username (case-insensitive).
 * `search` filters by username prefix.
 */
usersRouter.get(
  "/",
  asyncHandler(async (req, res) => {
    const me = req.auth.userId;
    const page = parsePositiveInt(req.query.page, 1, 10_000);
    const limit = parsePositiveInt(req.query.limit, 20, 100);
    const search = typeof req.query.search === "string" ? req.query.search.trim() : "";

    const searchFilter = search
      ? Prisma.sql`AND u.username ILIKE ${escapeLike(search) + "%"}`
      : Prisma.empty;

    const [rows, [{ total }]] = await Promise.all([
      db().$queryRaw<ListUserRow[]>`
        WITH stats AS (
          SELECT CASE WHEN m.sender_id = ${me} THEN m.receiver_id ELSE m.sender_id END AS other_id,
                 max(m.created_at) AS last_message_at,
                 count(*) FILTER (WHERE m.receiver_id = ${me} AND NOT m.read)::int AS unread_count
          FROM messages m
          WHERE (m.sender_id = ${me} OR m.receiver_id = ${me}) AND m.sender_id <> m.receiver_id
          GROUP BY 1
        )
        SELECT u.id, u.username, u.email, u.profile_photo, u.is_google,
               s.last_message_at, coalesce(s.unread_count, 0) AS unread_count
        FROM users u
        JOIN friendships f ON f.status = 'ACCEPTED'
          AND ((f.requester_id = ${me} AND f.addressee_id = u.id) OR (f.addressee_id = ${me} AND f.requester_id = u.id))
        LEFT JOIN stats s ON s.other_id = u.id
        WHERE u.id <> ${me} ${searchFilter}
        ORDER BY s.last_message_at DESC NULLS LAST, lower(u.username), u.id
        LIMIT ${limit} OFFSET ${(page - 1) * limit}`,
      db().$queryRaw<[{ total: number }]>`
        SELECT count(*)::int AS total
        FROM users u
        JOIN friendships f ON f.status = 'ACCEPTED'
          AND ((f.requester_id = ${me} AND f.addressee_id = u.id) OR (f.addressee_id = ${me} AND f.requester_id = u.id))
        WHERE u.id <> ${me} ${searchFilter}`,
    ]);

    const users = rows.map((r) => ({
      _id: r.id,
      username: r.username,
      email: r.email,
      profilePhoto: r.profile_photo,
      isGoogle: r.is_google,
      unreadCount: r.unread_count,
      lastMessageAt: r.last_message_at,
    }));
    res.json({ users, total, page, hasMore: page * limit < total });
  }),
);

usersRouter.patch(
  "/me",
  asyncHandler(async (req, res) => {
    const body = req.body ?? {};
    const current = await db().user.findUnique({ where: { id: req.auth.userId } });
    if (!current) throw new HttpError(404, "User not found");

    const data: Prisma.UserUpdateInput = {};
    if (body.username !== undefined) data.username = validateUsername(body.username);
    if (body.profilePhoto !== undefined) data.profilePhoto = validateProfilePhoto(body.profilePhoto);

    const { currentPassword, newPassword } = body;
    if (currentPassword || newPassword) {
      if (current.isGoogle) throw new HttpError(400, "Google accounts cannot change password");
      if (!currentPassword) throw new HttpError(400, "Current password is required");
      if (!newPassword) throw new HttpError(400, "New password is required");
      validatePassword(newPassword, "New password");
      const matches = Boolean(current.password) && (await bcrypt.compare(String(currentPassword), current.password));
      if (!matches) throw new HttpError(400, "Current password is incorrect");
      data.password = await bcrypt.hash(newPassword, 10);
    }

    const user = await db().user.update({ where: { id: current.id }, data, select: publicUserSelect });
    res.json({ user: toPublicUser(user) });
  }),
);

usersRouter.delete(
  "/me",
  asyncHandler(async (req, res) => {
    const me = req.auth.userId;
    const friends = await friendIds(me);
    // Messages, reactions and friendships are removed by ON DELETE CASCADE.
    await db().user.delete({ where: { id: me } });
    emitToUsers(friends, "friends:removed", { userId: me });
    emitToUsers(friends, "presence:update", { userId: me, online: false });
    await revokeToken(req.auth.token, req.auth.payload);
    disconnectUser(me);
    res.status(204).end();
  }),
);

type Relationship = "friend" | "incoming" | "outgoing" | "none";

/**
 * GET /users/search?q= — find people to add: an exact email address, or a username prefix
 * (at least 2 characters). Shows only name and photo (never the email) plus our relationship.
 */
usersRouter.get(
  "/search",
  asyncHandler(async (req, res) => {
    const me = req.auth.userId;
    const q = typeof req.query.q === "string" ? req.query.q.trim() : "";
    const byEmail = q.includes("@");
    if (byEmail ? q.length < 3 : q.length < 2) return res.json({ users: [] });

    const users = await db().user.findMany({
      where: {
        id: { not: me },
        ...(byEmail
          ? { email: q.toLowerCase() }
          : // Prisma passes the pattern to LIKE as-is, so escape % and _ ourselves.
            { username: { startsWith: escapeLike(q), mode: "insensitive" } }),
      },
      select: profileSelect,
      orderBy: [{ username: "asc" }, { id: "asc" }],
      take: 20,
    });

    const links = await db().friendship.findMany({
      where: { OR: users.map((u) => pairKey(me, u.id)) },
    });
    const linkByUser = new Map(links.map((l) => [l.requesterId === me ? l.addresseeId : l.requesterId, l]));

    res.json({
      users: users.map((u) => {
        const link = linkByUser.get(u.id);
        const relationship: Relationship = !link
          ? "none"
          : link.status === "ACCEPTED"
            ? "friend"
            : link.requesterId === me
              ? "outgoing"
              : "incoming";
        return { ...toProfile(u), relationship, requestId: link?.status === "PENDING" ? link.id : null };
      }),
    });
  }),
);

/** GET /users/:id — me or a friend; 403 for anyone else. */
usersRouter.get(
  "/:id",
  asyncHandler(async (req, res) => {
    const id = validateId(req.params.id, "user id");
    const user = await db().user.findUnique({ where: { id }, select: publicUserSelect });
    if (!user) throw new HttpError(404, "User not found");
    if (!(await areFriends(req.auth.userId, id))) throw new HttpError(403, "You are not friends with this user");
    res.json({ user: toPublicUser(user) });
  }),
);
