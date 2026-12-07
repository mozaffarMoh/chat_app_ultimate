export interface User {
  _id: string;
  username: string;
  email: string;
  profilePhoto: string;
  isGoogle: boolean;
}

/** What you can see about someone who isn't your friend (no email). */
export interface Profile {
  _id: string;
  username: string;
  profilePhoto: string;
}

export type Relationship = "friend" | "incoming" | "outgoing" | "none";

export interface SearchResult extends Profile {
  relationship: Relationship;
  /** Set while a request between us is pending. */
  requestId: string | null;
}

/** A pending request; `user` is the other person. */
export interface FriendRequest {
  _id: string;
  user: Profile;
  createdAt: string;
}

export interface FriendRequests {
  incoming: FriendRequest[];
  outgoing: FriendRequest[];
}

export type SendRequestResult = { status: "pending"; request: FriendRequest } | { status: "accepted"; user: Profile };

export interface ListUser extends User {
  unreadCount: number;
  lastMessageAt: string | null;
}

export interface Message {
  _id: string;
  sender: string;
  receiver: string;
  message: string;
  isAudio: boolean;
  duration: number;
  timestamp: string;
  editedAt: string | null;
  read: boolean;
  /** Preview of the message this replies to; null if not a reply or the original was deleted. */
  replyTo: ReplyPreview | null;
  reactions: Reaction[];
}

export interface ReplyPreview {
  _id: string;
  sender: string;
  /** Truncated text; empty for voice messages. */
  message: string;
  isAudio: boolean;
}

export interface Reaction {
  user: string;
  emoji: string;
}

export interface ReactionsUpdate {
  _id: string;
  sender: string;
  receiver: string;
  reactions: Reaction[];
}

export interface AuthResponse {
  token: string;
  user: User;
}

export interface UsersPage {
  users: ListUser[];
  total: number;
  page: number;
  hasMore: boolean;
}

export interface MessagesPage {
  messages: Message[];
  hasMore: boolean;
}

export type CallType = "audio" | "video";
