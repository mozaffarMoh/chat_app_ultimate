export const API_URL: string =
  import.meta.env.VITE_API_URL ?? "https://chatappapi-2w5v.onrender.com";

export const GOOGLE_CLIENT_ID: string =
  import.meta.env.VITE_GOOGLE_CLIENT_ID ??
  "202948221783-m98hb00hfk2d0v73bqrrev24f0ubui74.apps.googleusercontent.com";

export const MESSAGES_PAGE_SIZE = 30;
export const USERS_PAGE_SIZE = 20;
export const MAX_AVATAR_BYTES = 200 * 1024;
export const MAX_MESSAGE_LENGTH = 5000;

/** One-tap reactions offered on every message. */
export const QUICK_REACTIONS = ["👍", "❤️", "😂", "😮", "😢", "🙏"] as const;
