const { test, before, after, beforeEach } = require("node:test");
const assert = require("node:assert/strict");
const bcrypt = require("bcryptjs");
const { MongoClient, ObjectId } = require("mongodb");
const { MongoMemoryServer } = require("mongodb-memory-server");
const h = require("./helpers");
const { migrateFromMongo } = require("../scripts/migrate-from-mongo");

let mongod;
let mongo;
let mongoUrl;

before(async () => {
  await h.setup();
  mongod = await MongoMemoryServer.create();
  mongoUrl = mongod.getUri("chat");
  mongo = await MongoClient.connect(mongoUrl);
});
after(async () => {
  await mongo.close();
  await mongod.stop();
  await h.teardown();
});
beforeEach(async () => {
  await h.resetDb();
  await mongo.db().dropDatabase();
});

const quiet = () => {};

/** Seeds data shaped exactly like the v1 Mongoose models (Users / MessageBox). */
async function seedV1() {
  const alice = new ObjectId();
  const bob = new ObjectId();
  const ghost = new ObjectId(); // deleted account that still has messages
  await mongo.db().collection("users").insertMany([
    { _id: alice, username: "Alice", email: "Alice@Example.com", password: await bcrypt.hash("secret123", 10), profilePhoto: "data:image/png;base64,AAAA", unReadMessages: { x: 2 } },
    { _id: bob, username: "Bob", email: "bob@example.com", password: "", profilePhoto: "https://lh3.googleusercontent.com/x", isGoogle: true, googleId: "g-1" },
    { _id: new ObjectId(), username: "Alice dup", email: "alice@example.com", password: "x" },
  ]);
  const t0 = new Date("2024-05-01T10:00:00Z");
  const msgs = [
    { _id: new ObjectId(), message: "hi bob", isAudio: false, duration: 0, sender: String(alice), receiver: String(bob), timestamp: t0 },
    { _id: new ObjectId(), message: "data:audio/webm;base64,AAAA", isAudio: true, duration: 3.2, sender: String(bob), receiver: String(alice), timestamp: new Date(t0.getTime() + 1000) },
    { _id: new ObjectId(), message: "unread one", sender: String(bob), receiver: String(alice), timestamp: new Date(t0.getTime() + 2000), read: false },
    { _id: new ObjectId(), message: "from a deleted user", sender: String(ghost), receiver: String(alice), timestamp: t0 },
  ];
  await mongo.db().collection("messageboxes").insertMany(msgs);
  return { alice: String(alice), bob: String(bob), msgs };
}

test("copies users and messages, preserving ids and the v1 data quirks", async () => {
  const { alice, bob, msgs } = await seedV1();
  const stats = await migrateFromMongo(mongoUrl, quiet);
  assert.deepEqual(stats, { users: 2, skippedUsers: 1, messages: 3, orphanedMessages: 1, friendships: 1 });

  // People who chatted in v1 become friends; the first sender is the requester.
  const [f] = await h.prisma().friendship.findMany();
  assert.equal(f.status, "ACCEPTED");
  assert.equal(f.requesterId, alice);
  assert.equal(f.addresseeId, bob);
  assert.equal(f.userLowId, alice < bob ? alice : bob);

  const a = await h.prisma().user.findUnique({ where: { id: alice } });
  assert.equal(a.email, "alice@example.com"); // lower-cased, duplicate dropped
  const b = await h.prisma().user.findUnique({ where: { id: bob } });
  assert.equal(b.isGoogle, true);
  assert.equal(b.googleId, "g-1");

  const audio = await h.prisma().message.findUnique({ where: { id: String(msgs[1]._id) } });
  assert.equal(audio.isAudio, true);
  assert.equal(audio.duration, 3.2);
  assert.equal(audio.read, true); // v1 messages had no read flag -> treated as read
  const unread = await h.prisma().message.findUnique({ where: { id: String(msgs[2]._id) } });
  assert.equal(unread.read, false);
});

test("migrated users can log in with their old password and see their history", async () => {
  const { bob } = await seedV1();
  await migrateFromMongo(mongoUrl, quiet);

  const login = await h.api().post("/auth/login").send({ email: "alice@example.com", password: "secret123" });
  assert.equal(login.status, 200);
  const res = await h.api().get(`/conversations/${bob}/messages`).set(h.auth(login.body.token));
  assert.deepEqual(res.body.messages.map((m) => m.message), ["hi bob", "data:audio/webm;base64,AAAA", "unread one"]);

  const users = await h.api().get("/users").set(h.auth(login.body.token));
  assert.equal(users.body.users[0]._id, bob);
});

test("is safe to run twice", async () => {
  await seedV1();
  await migrateFromMongo(mongoUrl, quiet);
  const second = await migrateFromMongo(mongoUrl, quiet);
  assert.equal(second.messages, 0);
  assert.equal(second.friendships, 0);
  assert.equal(await h.prisma().friendship.count(), 1);
  assert.equal(await h.prisma().user.count(), 2);
  assert.equal(await h.prisma().message.count(), 3);
});
