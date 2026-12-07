import { Router, type Request } from "express";
import { db } from "../db.js";
import { requireAuth } from "../middleware/auth.js";
import { emitToUsers } from "../socket.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { requireFriends } from "../utils/friends.js";
import { HttpError } from "../utils/HttpError.js";
import { messageInclude, toPublicMessage } from "../utils/serializers.js";
import { validateEmoji, validateId, validateMessageText } from "../utils/validation.js";

export const messagesRouter = Router();
messagesRouter.use(requireAuth);

async function findOwnMessage(req: Request) {
  const id = validateId(req.params.id, "message id");
  const message = await db().message.findUnique({ where: { id } });
  if (!message) throw new HttpError(404, "Message not found");
  if (message.senderId !== req.auth.userId) throw new HttpError(403, "You can only change your own messages");
  return message;
}

messagesRouter.patch(
  "/:id",
  asyncHandler(async (req, res) => {
    const existing = await findOwnMessage(req);
    if (existing.isAudio) throw new HttpError(400, "Voice messages cannot be edited");

    const updated = await db().message.update({
      where: { id: existing.id },
      data: { content: validateMessageText(req.body?.text), editedAt: new Date() },
      include: messageInclude,
    });

    const message = toPublicMessage(updated);
    emitToUsers([updated.senderId, updated.receiverId], "message:updated", { message });
    res.json({ message });
  }),
);

messagesRouter.delete(
  "/:id",
  asyncHandler(async (req, res) => {
    const message = await findOwnMessage(req);
    await db().message.delete({ where: { id: message.id } });

    emitToUsers([message.senderId, message.receiverId], "message:deleted", {
      _id: message.id,
      sender: message.senderId,
      receiver: message.receiverId,
    });
    res.status(204).end();
  }),
);

/** A message in a conversation the current user is part of (sender or receiver). */
async function findVisibleMessage(req: Request) {
  const id = validateId(req.params.id, "message id");
  const me = req.auth.userId;
  const message = await db().message.findFirst({
    where: { id, OR: [{ senderId: me }, { receiverId: me }] },
    select: { id: true, senderId: true, receiverId: true },
  });
  if (!message) throw new HttpError(404, "Message not found");
  await requireFriends(me, message.senderId === me ? message.receiverId : message.senderId);
  return message;
}

async function broadcastReactions(message: { id: string; senderId: string; receiverId: string }) {
  const reactions = await db().messageReaction.findMany({
    where: { messageId: message.id },
    orderBy: { createdAt: "asc" },
    select: { userId: true, emoji: true },
  });
  const payload = {
    _id: message.id,
    sender: message.senderId,
    receiver: message.receiverId,
    reactions: reactions.map((r) => ({ user: r.userId, emoji: r.emoji })),
  };
  emitToUsers([message.senderId, message.receiverId], "message:reactions", payload);
  return payload;
}

/** PUT /messages/:id/reaction {emoji} — sets (or replaces) my reaction. */
messagesRouter.put(
  "/:id/reaction",
  asyncHandler(async (req, res) => {
    const message = await findVisibleMessage(req);
    const emoji = validateEmoji(req.body?.emoji);
    const key = { messageId_userId: { messageId: message.id, userId: req.auth.userId } };
    await db().messageReaction.upsert({
      where: key,
      create: { messageId: message.id, userId: req.auth.userId, emoji },
      // Changing the emoji moves the reaction to the end, like a fresh reaction.
      update: { emoji, createdAt: new Date() },
    });
    res.json(await broadcastReactions(message));
  }),
);

/** DELETE /messages/:id/reaction — removes my reaction (no-op if there is none). */
messagesRouter.delete(
  "/:id/reaction",
  asyncHandler(async (req, res) => {
    const message = await findVisibleMessage(req);
    await db().messageReaction.deleteMany({ where: { messageId: message.id, userId: req.auth.userId } });
    res.json(await broadcastReactions(message));
  }),
);
