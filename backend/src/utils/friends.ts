import { db } from "../db.js";
import { HttpError } from "./HttpError.js";

/**
 * The two ids of a pair in a fixed order (plain code-unit comparison, which matches
 * PostgreSQL's COLLATE "C" for our ASCII ids). Used for the unique pair columns.
 */
export function pairKey(a: string, b: string) {
  return a < b ? { userLowId: a, userHighId: b } : { userLowId: b, userHighId: a };
}

export async function findFriendship(a: string, b: string) {
  return db().friendship.findUnique({ where: { userLowId_userHighId: pairKey(a, b) } });
}

export async function areFriends(a: string, b: string): Promise<boolean> {
  if (a === b) return true;
  const row = await findFriendship(a, b);
  return row?.status === "ACCEPTED";
}

/** Ids of everyone `userId` is friends with. */
export async function friendIds(userId: string): Promise<string[]> {
  const rows = await db().friendship.findMany({
    where: { status: "ACCEPTED", OR: [{ requesterId: userId }, { addresseeId: userId }] },
    select: { requesterId: true, addresseeId: true },
  });
  return rows.map((r) => (r.requesterId === userId ? r.addresseeId : r.requesterId));
}

/** Throws 403 unless the two users are friends (talking to yourself is always allowed). */
export async function requireFriends(me: string, other: string) {
  if (!(await areFriends(me, other))) throw new HttpError(403, "You can only do this with friends");
}
