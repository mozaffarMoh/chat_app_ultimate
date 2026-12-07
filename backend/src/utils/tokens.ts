import { createHash } from "node:crypto";
import jwt, { type JwtPayload } from "jsonwebtoken";
import { config } from "../config.js";
import { db } from "../db.js";
import { HttpError } from "./HttpError.js";
import { publicUserSelect } from "./serializers.js";

export interface TokenPayload extends JwtPayload {
  userId: string;
}

const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

export function signToken(userId: string): string {
  return jwt.sign({ userId }, config.jwtSecret, { expiresIn: config.jwtExpiresIn });
}

/**
 * Verifies a JWT, rejects revoked tokens, and loads the user.
 * Throws HttpError(401) on any failure.
 */
export async function authenticate(token: string | null | undefined) {
  if (!token) throw new HttpError(401, "Authentication required");

  let payload: TokenPayload;
  try {
    payload = jwt.verify(token, config.jwtSecret) as TokenPayload;
  } catch (err) {
    throw new HttpError(
      401,
      err instanceof jwt.TokenExpiredError ? "Session expired, please log in again" : "Invalid token",
    );
  }
  if (typeof payload.userId !== "string") throw new HttpError(401, "Invalid token");

  const revoked = await db().revokedToken.findUnique({ where: { tokenHash: hashToken(token) } });
  if (revoked) throw new HttpError(401, "Session ended, please log in again");

  const user = await db().user.findUnique({ where: { id: payload.userId }, select: publicUserSelect });
  if (!user) throw new HttpError(401, "User no longer exists");

  return { user, payload };
}

export async function revokeToken(token: string, payload: TokenPayload) {
  const expiresAt = payload.exp ? new Date(payload.exp * 1000) : new Date(Date.now() + 7 * 86_400_000);
  await db().$transaction([
    // Housekeeping: drop revocations whose tokens have expired on their own.
    db().revokedToken.deleteMany({ where: { expiresAt: { lt: new Date() } } }),
    db().revokedToken.upsert({
      where: { tokenHash: hashToken(token) },
      create: { tokenHash: hashToken(token), expiresAt },
      update: {},
    }),
  ]);
}
