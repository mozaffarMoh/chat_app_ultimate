/**
 * One-off copy of a v1/v2 MongoDB database into PostgreSQL.
 *
 *   MONGO_URL="mongodb+srv://..." DATABASE_URL="postgresql://..." npm run migrate:mongo
 *
 * - Run `npm run db:deploy` first so the tables exist.
 * - IDs are preserved (Mongo ObjectId hex strings), so existing links keep working.
 * - Messages whose sender or receiver no longer exists are skipped.
 * - Messages stored before v2 have no `read` flag; they are imported as read.
 * - Safe to re-run: rows that already exist are skipped.
 * - Logged-out tokens (blacklist) are not copied; all users simply log in again.
 */
import "dotenv/config";
import { MongoClient, type Document } from "mongodb";
import { db, disconnectDb } from "../src/db.js";
import type { Prisma } from "../src/generated/prisma/client.js";

const BATCH = 500;

const str = (v: unknown, fallback = "") => (typeof v === "string" ? v : fallback);
const date = (v: unknown) => (v instanceof Date && !Number.isNaN(v.getTime()) ? v : new Date());

export interface MigrationStats {
  users: number;
  skippedUsers: number;
  messages: number;
  orphanedMessages: number;
  friendships: number;
}

export async function migrateFromMongo(mongoUrl: string, log: (line: string) => void = console.log): Promise<MigrationStats> {
  const mongo = await MongoClient.connect(mongoUrl);
  const source = mongo.db(); // database named in the URL (Mongoose default: "test")
  log(`Reading from MongoDB database "${source.databaseName}"`);

  // ---- users ----
  const seenEmails = new Set<string>();
  const userIds = new Set<string>();
  let users: Prisma.UserCreateManyInput[] = [];
  let skippedUsers = 0;
  for await (const u of source.collection("users").find()) {
    const email = str(u.email).trim().toLowerCase();
    if (!email || seenEmails.has(email)) {
      skippedUsers++; // Mongo had no unique index on email; keep the first account
      continue;
    }
    seenEmails.add(email);
    const id = String(u._id);
    userIds.add(id);
    users.push({
      id,
      username: str(u.username, email.split("@")[0]).trim() || email.split("@")[0],
      email,
      password: str(u.password),
      profilePhoto: str(u.profilePhoto),
      isGoogle: u.isGoogle === true,
      googleId: typeof u.googleId === "string" ? u.googleId : null,
      createdAt: (u._id as { getTimestamp?: () => Date }).getTimestamp?.() ?? new Date(),
    });
    if (users.length >= BATCH) {
      await db().user.createMany({ data: users, skipDuplicates: true });
      users = [];
    }
  }
  if (users.length) await db().user.createMany({ data: users, skipDuplicates: true });
  log(`Users: ${userIds.size} imported, ${skippedUsers} skipped (missing/duplicate email)`);

  // ---- messages ----
  let imported = 0;
  let orphaned = 0;
  let batch: Document[] = [];
  const flush = async () => {
    if (!batch.length) return;
    const { count } = await db().message.createMany({
      skipDuplicates: true,
      data: batch.map((m) => ({
        id: String(m._id),
        senderId: str(m.sender),
        receiverId: str(m.receiver),
        content: str(m.message),
        isAudio: m.isAudio === true,
        duration: Number.isFinite(Number(m.duration)) ? Number(m.duration) : 0,
        read: m.read !== false,
        createdAt: date(m.timestamp),
        editedAt: m.editedAt instanceof Date ? m.editedAt : null,
      })),
    });
    imported += count;
    batch = [];
  };
  for await (const m of source.collection("messageboxes").find()) {
    if (!userIds.has(str(m.sender)) || !userIds.has(str(m.receiver))) {
      orphaned++;
      continue;
    }
    batch.push(m);
    if (batch.length >= BATCH) await flush();
  }
  await flush();
  log(`Messages: ${imported} imported, ${orphaned} skipped (sender/receiver no longer exists)`);

  // ---- friendships ----
  // v1 had no friend requests: everyone who exchanged messages becomes friends (same rule as the
  // 20261207230000_friendships migration). Ids are compared with COLLATE "C" to match pairKey().
  const friendships = await db().$executeRaw`
    INSERT INTO friendships (id, requester_id, addressee_id, user_low_id, user_high_id, status, created_at, responded_at)
    SELECT gen_random_uuid()::text, f.sender_id, f.receiver_id,
           LEAST(f.sender_id COLLATE "C", f.receiver_id COLLATE "C"), GREATEST(f.sender_id COLLATE "C", f.receiver_id COLLATE "C"),
           'ACCEPTED', f.created_at, f.created_at
    FROM (
      SELECT DISTINCT ON (LEAST(sender_id COLLATE "C", receiver_id COLLATE "C"), GREATEST(sender_id COLLATE "C", receiver_id COLLATE "C"))
             sender_id, receiver_id, created_at
      FROM messages
      WHERE sender_id <> receiver_id
      ORDER BY LEAST(sender_id COLLATE "C", receiver_id COLLATE "C"), GREATEST(sender_id COLLATE "C", receiver_id COLLATE "C"), created_at
    ) AS f
    ON CONFLICT (user_low_id, user_high_id) DO NOTHING`;
  log(`Friendships: ${friendships} created from existing conversations`);

  await mongo.close();
  return { users: userIds.size, skippedUsers, messages: imported, orphanedMessages: orphaned, friendships };
}

async function main() {
  const mongoUrl = process.env.MONGO_URL;
  if (!mongoUrl) throw new Error("Set MONGO_URL to the source MongoDB connection string");
  if (!process.env.DATABASE_URL) throw new Error("Set DATABASE_URL to the target PostgreSQL database");
  await migrateFromMongo(mongoUrl);
  await disconnectDb();
}

if (require.main === module) {
  main().catch(async (err) => {
    console.error(err);
    await disconnectDb();
    process.exit(1);
  });
}
