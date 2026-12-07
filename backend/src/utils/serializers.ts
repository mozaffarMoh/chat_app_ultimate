import type { Prisma, User } from "../generated/prisma/client.js";

const REPLY_PREVIEW_LENGTH = 200;

/** Public user shape. `_id` is kept for API compatibility with the v1/v2 clients. */
export interface PublicUser {
  _id: string;
  username: string;
  email: string;
  profilePhoto: string;
  isGoogle: boolean;
}

export interface PublicMessage {
  _id: string;
  sender: string;
  receiver: string;
  message: string;
  isAudio: boolean;
  duration: number;
  timestamp: Date;
  editedAt: Date | null;
  read: boolean;
  /** Preview of the message this one replies to; null if not a reply or the original was deleted. */
  replyTo: PublicReplyPreview | null;
  /** In the order they were added. */
  reactions: PublicReaction[];
}

export interface PublicReplyPreview {
  _id: string;
  sender: string;
  /** Text (truncated); empty for voice messages so audio data is never duplicated. */
  message: string;
  isAudio: boolean;
}

export interface PublicReaction {
  user: string;
  emoji: string;
}

/** Relations every message response needs. Pass to `include` on message queries. */
export const messageInclude = {
  replyTo: { select: { id: true, senderId: true, content: true, isAudio: true } },
  reactions: { select: { userId: true, emoji: true }, orderBy: { createdAt: "asc" } },
} as const satisfies Prisma.MessageInclude;

export type MessageWithRelations = Prisma.MessageGetPayload<{ include: typeof messageInclude }>;

export const toPublicUser = (u: Pick<User, "id" | "username" | "email" | "profilePhoto" | "isGoogle">): PublicUser => ({
  _id: u.id,
  username: u.username,
  email: u.email,
  profilePhoto: u.profilePhoto,
  isGoogle: u.isGoogle,
});

export const toPublicMessage = (m: MessageWithRelations): PublicMessage => ({
  _id: m.id,
  sender: m.senderId,
  receiver: m.receiverId,
  message: m.content,
  isAudio: m.isAudio,
  duration: m.duration,
  timestamp: m.createdAt,
  editedAt: m.editedAt,
  read: m.read,
  replyTo: m.replyTo
    ? {
        _id: m.replyTo.id,
        sender: m.replyTo.senderId,
        message: m.replyTo.isAudio ? "" : m.replyTo.content.slice(0, REPLY_PREVIEW_LENGTH),
        isAudio: m.replyTo.isAudio,
      }
    : null,
  reactions: m.reactions.map((r) => ({ user: r.userId, emoji: r.emoji })),
});

/** What anyone may see about a user who is not (yet) their friend: no email. */
export interface Profile {
  _id: string;
  username: string;
  profilePhoto: string;
}

export const profileSelect = { id: true, username: true, profilePhoto: true } as const;

export const toProfile = (u: Pick<User, "id" | "username" | "profilePhoto">): Profile => ({
  _id: u.id,
  username: u.username,
  profilePhoto: u.profilePhoto,
});

/** Columns safe to load for a user (never the password hash). */
export const publicUserSelect = {
  id: true,
  username: true,
  email: true,
  profilePhoto: true,
  isGoogle: true,
} as const;
