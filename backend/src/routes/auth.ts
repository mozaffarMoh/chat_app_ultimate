import { Router } from "express";
import bcrypt from "bcryptjs";
import { rateLimit } from "express-rate-limit";
import { config } from "../config.js";
import { db } from "../db.js";
import { requireAuth } from "../middleware/auth.js";
import { disconnectUser } from "../socket.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { HttpError } from "../utils/HttpError.js";
import { publicUserSelect, toPublicUser } from "../utils/serializers.js";
import { revokeToken, signToken } from "../utils/tokens.js";
import type { PublicUserRow } from "../utils/types.js";
import { validateEmail, validatePassword, validateProfilePhoto, validateUsername } from "../utils/validation.js";

export const authRouter = Router();

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  skip: () => config.isTest,
  message: { message: "Too many attempts, please try again later" },
});

const authResponse = (user: PublicUserRow, extra: Record<string, unknown> = {}) => ({
  token: signToken(user.id),
  user: toPublicUser(user),
  ...extra,
});

authRouter.post(
  "/register",
  authLimiter,
  asyncHandler(async (req, res) => {
    const body = req.body ?? {};
    const username = validateUsername(body.username);
    const email = validateEmail(body.email);
    const password = validatePassword(body.password);
    const profilePhoto = validateProfilePhoto(body.profilePhoto);

    if (await db().user.findUnique({ where: { email }, select: { id: true } })) {
      throw new HttpError(409, "An account with this email already exists");
    }

    const user = await db().user.create({
      data: { username, email, password: await bcrypt.hash(password, 10), profilePhoto },
      select: publicUserSelect,
    });
    res.status(201).json(authResponse(user));
  }),
);

authRouter.post(
  "/login",
  authLimiter,
  asyncHandler(async (req, res) => {
    const body = req.body ?? {};
    const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const password = typeof body.password === "string" ? body.password : "";
    if (!email || !password) throw new HttpError(400, "Email and password are required");

    const user = await db().user.findUnique({ where: { email } });
    const valid = Boolean(user?.password) && (await bcrypt.compare(password, user!.password));
    if (!user || !valid) throw new HttpError(401, "Invalid email or password");

    res.json(authResponse(user));
  }),
);

interface GoogleTokenInfo {
  aud?: string;
  sub?: string;
  email?: string;
  email_verified?: boolean | string;
  name?: string;
  picture?: string;
}

async function verifyGoogleCredential(credential: string) {
  if (!config.googleClientId) throw new HttpError(500, "Google sign-in is not configured");

  let payload: GoogleTokenInfo;
  try {
    const response = await fetch(`https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(credential)}`);
    if (!response.ok) throw new Error(`tokeninfo ${response.status}`);
    payload = (await response.json()) as GoogleTokenInfo;
  } catch {
    throw new HttpError(401, "Invalid Google credential");
  }

  const emailVerified = payload.email_verified === true || payload.email_verified === "true";
  if (payload.aud !== config.googleClientId || !payload.email || !emailVerified) {
    throw new HttpError(401, "Invalid Google credential");
  }
  return { ...payload, email: payload.email };
}

authRouter.post(
  "/google",
  authLimiter,
  asyncHandler(async (req, res) => {
    const credential = req.body?.credential;
    if (typeof credential !== "string" || !credential) throw new HttpError(400, "Google credential is required");

    const { sub, email, name, picture } = await verifyGoogleCredential(credential);
    const normalizedEmail = email.toLowerCase();

    let user = await db().user.findUnique({ where: { email: normalizedEmail }, select: publicUserSelect });
    let created = false;
    if (!user) {
      user = await db().user.create({
        data: {
          username: name || normalizedEmail.split("@")[0],
          email: normalizedEmail,
          profilePhoto: picture ?? "",
          googleId: sub,
          isGoogle: true,
        },
        select: publicUserSelect,
      });
      created = true;
    }
    res.json(authResponse(user, { created }));
  }),
);

authRouter.post(
  "/logout",
  requireAuth,
  asyncHandler(async (req, res) => {
    await revokeToken(req.auth.token, req.auth.payload);
    disconnectUser(req.auth.userId);
    res.status(204).end();
  }),
);

authRouter.get("/me", requireAuth, (req, res) => {
  res.json({ user: toPublicUser(req.auth.user) });
});
