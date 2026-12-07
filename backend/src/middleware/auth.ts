import type { RequestHandler } from "express";
import type { PublicUserRow } from "../utils/types.js";
import { authenticate, type TokenPayload } from "../utils/tokens.js";

export interface AuthContext {
  user: PublicUserRow;
  userId: string;
  token: string;
  payload: TokenPayload;
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      /** Set by requireAuth; only read it in routes mounted behind that middleware. */
      auth: AuthContext;
    }
  }
}

/** Requires a valid `Authorization: Bearer <jwt>` header. */
export const requireAuth: RequestHandler = async (req, _res, next) => {
  try {
    const [scheme, token] = (req.get("authorization") ?? "").split(" ");
    const bearer = scheme === "Bearer" ? token : null;
    const { user, payload } = await authenticate(bearer);
    req.auth = { user, userId: user.id, token: bearer!, payload };
    next();
  } catch (err) {
    next(err);
  }
};
