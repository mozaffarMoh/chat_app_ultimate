-- CreateEnum
CREATE TYPE "friendship_status" AS ENUM ('PENDING', 'ACCEPTED');

-- CreateTable
CREATE TABLE "friendships" (
    "id" TEXT NOT NULL,
    "requester_id" TEXT NOT NULL,
    "addressee_id" TEXT NOT NULL,
    "user_low_id" TEXT NOT NULL,
    "user_high_id" TEXT NOT NULL,
    "status" "friendship_status" NOT NULL DEFAULT 'PENDING',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "responded_at" TIMESTAMP(3),

    CONSTRAINT "friendships_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "friendships_addressee_id_status_idx" ON "friendships"("addressee_id", "status");

-- CreateIndex
CREATE INDEX "friendships_requester_id_status_idx" ON "friendships"("requester_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "friendships_user_low_id_user_high_id_key" ON "friendships"("user_low_id", "user_high_id");

-- AddForeignKey
ALTER TABLE "friendships" ADD CONSTRAINT "friendships_requester_id_fkey" FOREIGN KEY ("requester_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "friendships" ADD CONSTRAINT "friendships_addressee_id_fkey" FOREIGN KEY ("addressee_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Backfill: people who already exchanged messages become friends, so nobody loses existing chats.
-- Ids are compared byte-wise (COLLATE "C") to match pairKey() in src/utils/friends.ts.
-- The sender of the first message in each conversation is recorded as the requester.
INSERT INTO "friendships" ("id", "requester_id", "addressee_id", "user_low_id", "user_high_id", "status", "created_at", "responded_at")
SELECT gen_random_uuid()::text, first.sender_id, first.receiver_id,
       LEAST(first.sender_id COLLATE "C", first.receiver_id COLLATE "C"), GREATEST(first.sender_id COLLATE "C", first.receiver_id COLLATE "C"),
       'ACCEPTED', first.created_at, first.created_at
FROM (
  SELECT DISTINCT ON (LEAST(sender_id COLLATE "C", receiver_id COLLATE "C"), GREATEST(sender_id COLLATE "C", receiver_id COLLATE "C")) sender_id, receiver_id, created_at
  FROM "messages"
  WHERE sender_id <> receiver_id
  ORDER BY LEAST(sender_id COLLATE "C", receiver_id COLLATE "C"), GREATEST(sender_id COLLATE "C", receiver_id COLLATE "C"), created_at
) AS first
ON CONFLICT ("user_low_id", "user_high_id") DO NOTHING;
