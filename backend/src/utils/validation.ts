import { HttpError } from "./HttpError.js";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
// UUIDs (new rows) or 24-char hex Mongo ObjectIds (rows migrated from MongoDB).
const ID_RE = /^(?:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}|[0-9a-f]{24})$/i;
const MAX_PHOTO_BYTES = 200 * 1024;
const MAX_AUDIO_BYTES = 8 * 1024 * 1024;
const MAX_TEXT_LENGTH = 5000;

/** Decoded byte size of a base64 data URL payload. */
export function dataUrlBytes(dataUrl: string): number {
  const base64 = dataUrl.slice(dataUrl.indexOf(",") + 1);
  const padding = base64.endsWith("==") ? 2 : base64.endsWith("=") ? 1 : 0;
  return Math.floor((base64.length * 3) / 4) - padding;
}

export function requireString(value: unknown, field: string, { min = 1, max = 200 } = {}): string {
  if (typeof value !== "string") throw new HttpError(400, `${field} is required`);
  const trimmed = value.trim();
  if (trimmed.length < min) {
    throw new HttpError(400, min > 1 ? `${field} must be at least ${min} characters` : `${field} is required`);
  }
  if (trimmed.length > max) throw new HttpError(400, `${field} must be at most ${max} characters`);
  return trimmed;
}

export function validateEmail(value: unknown): string {
  const email = requireString(value, "Email", { max: 254 }).toLowerCase();
  if (!EMAIL_RE.test(email)) throw new HttpError(400, "Email is not valid");
  return email;
}

export function validatePassword(value: unknown, field = "Password"): string {
  if (typeof value !== "string" || value.length < 6) {
    throw new HttpError(400, `${field} must be at least 6 characters`);
  }
  if (value.length > 128) throw new HttpError(400, `${field} must be at most 128 characters`);
  return value;
}

export function validateUsername(value: unknown): string {
  return requireString(value, "Username", { min: 2, max: 40 });
}

/** profilePhoto: "" (none), an http(s) URL (Google), or a data:image base64 URL <= 200KB. */
export function validateProfilePhoto(value: unknown): string {
  if (value === undefined || value === null || value === "") return "";
  if (typeof value !== "string") throw new HttpError(400, "Profile photo is not valid");
  if (/^https?:\/\//i.test(value)) return value;
  if (!/^data:image\/[a-z0-9.+-]+;base64,/i.test(value)) {
    throw new HttpError(400, "Profile photo must be an image");
  }
  if (dataUrlBytes(value) > MAX_PHOTO_BYTES) {
    throw new HttpError(413, "Image too large. Please upload an image smaller than 200KB.");
  }
  return value;
}

export function validateMessageText(value: unknown): string {
  return requireString(value, "Message", { max: MAX_TEXT_LENGTH });
}

export function validateAudio(value: unknown): string {
  if (typeof value !== "string" || !/^data:audio\/[a-z0-9.+-]+(;[^,]*)?;base64,/i.test(value)) {
    throw new HttpError(400, "Audio must be a base64 audio data URL");
  }
  if (dataUrlBytes(value) > MAX_AUDIO_BYTES) throw new HttpError(413, "Audio message is too large");
  return value;
}

// One emoji, possibly a multi-codepoint sequence (skin tones, ZWJ families, flags, keycaps).
const EMOJI_RE = /^(?:\p{Extended_Pictographic}|\p{Regional_Indicator}|[#*0-9]\uFE0F?\u20E3)(?:\p{Emoji_Modifier}|\uFE0F|\u20E3|\u200D(?:\p{Extended_Pictographic}|\p{Regional_Indicator})|\p{Regional_Indicator}|\p{Extended_Pictographic})*$/u;

export function validateEmoji(value: unknown): string {
  if (typeof value !== "string" || value.length > 32 || !EMOJI_RE.test(value)) {
    throw new HttpError(400, "Reaction must be a single emoji");
  }
  return value;
}

export function validateId(value: unknown, field = "id"): string {
  if (typeof value !== "string" || !ID_RE.test(value)) throw new HttpError(400, `Invalid ${field}`);
  return value;
}

/** Escapes %, _ and \ so user input is matched literally in a LIKE pattern. */
export function escapeLike(text: string): string {
  return text.replace(/[\\%_]/g, "\\$&");
}

export function parsePositiveInt(value: unknown, fallback: number, max: number): number {
  const n = Number.parseInt(String(value), 10);
  if (!Number.isFinite(n) || n < 1) return fallback;
  return Math.min(n, max);
}
