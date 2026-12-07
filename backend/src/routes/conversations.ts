import { Router } from "express";
import { db } from "../db.js";
import type { Prisma } from "../generated/prisma/client.js";
import { requireAuth } from "../middleware/auth.js";
import { emitToUsers } from "../socket.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { requireFriends } from "../utils/friends.js";
import { HttpError } from "../utils/HttpError.js";
import { messageInclude, toPublicMessage } from "../utils/serializers.js";
import { parsePositiveInt, validateAudio, validateId, validateMessageText } from "../utils/validation.js";

export const conversationsRouter = Router();
conversationsRouter.use(requireAuth);

const between = (a: string, b: string): Prisma.MessageWhereInput => ({
  OR: [
    { senderId: a, receiverId: b },
    { senderId: b, receiverId: a },
  ],
});

/** GET /conversations/:userId/messages?before=<messageId>&limit=30 — newest page, returned oldest-first. */
conversationsRouter.get(
  "/:userId/messages",
  asyncHandler(async (req, res) => {
    const me = req.auth.userId;
    const other = validateId(req.params.userId, "user id");
    const limit = parsePositiveInt(req.query.limit, 30, 100);
    await requireFriends(me, other);

    const where: Prisma.MessageWhereInput = between(me, other);
    if (req.query.before !== undefined) {
      const beforeId = validateId(req.query.before, "before");
      const anchor = await db().message.findFirst({ where: { id: beforeId, ...between(me, other) } });
      if (!anchor) throw new HttpError(400, "Invalid before");
      // Keyset pagination on (created_at, id), matching the index order.
      where.AND = {
        OR: [{ createdAt: { lt: anchor.createdAt } }, { createdAt: anchor.createdAt, id: { lt: anchor.id } }],
      };
    }

    const rows = await db().message.findMany({
      where,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: limit + 1,
      include: messageInclude,
    });
    const hasMore = rows.length > limit;
    const messages = rows.slice(0, limit).reverse().map(toPublicMessage);

    if (other !== me) {
      const { count } = await db().message.updateMany({
        where: { senderId: other, receiverId: me, read: false },
        data: { read: true },
      });
      if (count > 0) {
        emitToUsers([other], "messages:read", { by: me, with: other });
        // The page we just loaded may contain messages we have now marked as read.
        for (const m of messages) if (m.sender === other) m.read = true;
      }
    }

    res.json({ messages, hasMore });
  }),
);

/** POST /conversations/:userId/messages — {text} or {audio, duration}, optionally with {replyTo: messageId}. */
conversationsRouter.post(
  "/:userId/messages",
  asyncHandler(async (req, res) => {
    const me = req.auth.userId;
    const other = validateId(req.params.userId, "user id");
    const body = req.body ?? {};

    if (other !== me && !(await db().user.findUnique({ where: { id: other }, select: { id: true } }))) {
      throw new HttpError(404, "Receiver not found");
    }
    await requireFriends(me, other);

    let replyToId: string | null = null;
    if (body.replyTo !== undefined && body.replyTo !== null) {
      replyToId = validateId(body.replyTo, "replyTo");
      // Only messages from this same conversation can be replied to.
      const original = await db().message.findFirst({ where: { id: replyToId, ...between(me, other) }, select: { id: true } });
      if (!original) throw new HttpError(400, "The message you are replying to does not exist");
    }

    const isAudio = body.audio !== undefined;
    const duration = Number(body.duration);
    const created = await db().message.create({
      data: {
        senderId: me,
        receiverId: other,
        content: isAudio ? validateAudio(body.audio) : validateMessageText(body.text),
        isAudio,
        duration: isAudio && Number.isFinite(duration) && duration > 0 ? duration : 0,
        // A note to yourself is read by definition.
        read: other === me,
        replyToId,
      },
      include: messageInclude,
    });

    const message = toPublicMessage(created);
    emitToUsers([me, other], "message:new", { message });
    res.status(201).json({ message });
  }),
);
