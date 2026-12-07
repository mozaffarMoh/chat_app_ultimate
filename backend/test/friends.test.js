const { test, describe, before, after, beforeEach, afterEach } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const h = require("./helpers");

before(h.setup);
after(h.teardown);
beforeEach(h.resetDb);

let sockets = [];
afterEach(() => {
  sockets.forEach((s) => s.close());
  sockets = [];
});
async function connect(token) {
  const s = await h.connectSocket(token);
  sockets.push(s);
  return s;
}

const as = (u) => ({
  get: (url) => h.api().get(url).set(h.auth(u.token)),
  post: (url, body) => h.api().post(url).set(h.auth(u.token)).send(body),
  put: (url, body) => h.api().put(url).set(h.auth(u.token)).send(body),
  del: (url) => h.api().delete(url).set(h.auth(u.token)),
});
const request = (from, to) => as(from).post("/friends/requests", { userId: to.user._id });
const requests = async (u) => (await as(u).get("/friends/requests")).body;
const listIds = async (u) => (await as(u).get("/users")).body.users.map((x) => x._id);
const profile = (u) => ({ _id: u.user._id, username: u.user.username, profilePhoto: u.user.profilePhoto });

describe("friend requests", () => {
  test("send, see on both sides, accept -> friends", async () => {
    const a = await h.registerUser({ username: "Ana" });
    const b = await h.registerUser({ username: "Ben" });

    const sent = await request(a, b);
    assert.equal(sent.status, 201);
    assert.equal(sent.body.status, "pending");
    assert.deepEqual(sent.body.request.user, profile(b));

    const forB = await requests(b);
    assert.equal(forB.incoming.length, 1);
    assert.deepEqual(forB.incoming[0].user, profile(a));
    assert.equal(forB.incoming[0].user.email, undefined);
    assert.deepEqual(forB.outgoing, []);
    assert.equal((await requests(a)).outgoing[0]._id, sent.body.request._id);

    // Not friends yet
    assert.deepEqual(await listIds(a), []);

    const accepted = await as(b).post(`/friends/requests/${forB.incoming[0]._id}/accept`);
    assert.equal(accepted.status, 200);
    assert.deepEqual(accepted.body, { status: "accepted", user: profile(a) });
    assert.deepEqual(await listIds(a), [b.user._id]);
    assert.deepEqual(await listIds(b), [a.user._id]);
    assert.deepEqual(await requests(a), { incoming: [], outgoing: [] });
  });

  test("only the receiver can accept; sender can cancel; receiver can decline", async () => {
    const a = await h.registerUser();
    const b = await h.registerUser();
    const c = await h.registerUser();
    const id = (await request(a, b)).body.request._id;

    assert.equal((await as(a).post(`/friends/requests/${id}/accept`)).status, 404);
    assert.equal((await as(c).post(`/friends/requests/${id}/accept`)).status, 404);
    assert.equal((await as(c).del(`/friends/requests/${id}`)).status, 404);

    assert.equal((await as(a).del(`/friends/requests/${id}`)).status, 204); // cancel
    assert.deepEqual(await requests(b), { incoming: [], outgoing: [] });

    const id2 = (await request(a, b)).body.request._id; // can ask again
    assert.equal((await as(b).del(`/friends/requests/${id2}`)).status, 204); // decline
    assert.equal((await as(b).post(`/friends/requests/${id2}/accept`)).status, 404);
    assert.deepEqual(await listIds(b), []);
  });

  test("requesting someone who already asked you accepts their request", async () => {
    const a = await h.registerUser();
    const b = await h.registerUser();
    await request(a, b);
    const res = await request(b, a);
    assert.equal(res.status, 200);
    assert.equal(res.body.status, "accepted");
    assert.deepEqual(await listIds(a), [b.user._id]);
  });

  test("duplicates, self, strangers and bad ids", async () => {
    const a = await h.registerUser();
    const b = await h.registerUser();
    const first = await request(a, b);
    const again = await request(a, b);
    assert.equal(again.status, 200);
    assert.equal(again.body.request._id, first.body.request._id);
    assert.equal(await h.prisma().friendship.count(), 1);

    assert.equal((await request(a, a)).status, 400);
    assert.equal((await as(a).post("/friends/requests", { userId: "507f1f77bcf86cd799439011" })).status, 404);
    assert.equal((await as(a).post("/friends/requests", { userId: "nope" })).status, 400);
    assert.equal((await as(a).post("/friends/requests/nope/accept")).status, 400);

    await h.befriend(a, b);
    assert.equal((await request(a, b)).status, 409);
  });

  test("unfriend hides the chat; messages come back after becoming friends again", async () => {
    const a = await h.registerUser();
    const b = await h.registerUser();
    await h.befriend(a, b);
    await as(a).post(`/conversations/${b.user._id}/messages`, { text: "hello" });

    assert.equal((await as(b).del(`/friends/${a.user._id}`)).status, 204);
    assert.equal((await as(b).del(`/friends/${a.user._id}`)).status, 404);
    assert.deepEqual(await listIds(a), []);
    assert.equal((await as(a).get(`/conversations/${b.user._id}/messages`)).status, 403);

    await h.befriend(a, b);
    const msgs = await as(a).get(`/conversations/${b.user._id}/messages`);
    assert.deepEqual(msgs.body.messages.map((m) => m.message), ["hello"]);
  });
});

describe("only friends can see and talk to each other", () => {
  test("strangers: no list entry, no profile, no messages, no reactions", async () => {
    const a = await h.registerUser();
    const stranger = await h.registerUser();
    const friend = await h.registerUser();
    await h.befriend(a, friend);
    const m = (await as(a).post(`/conversations/${friend.user._id}/messages`, { text: "hi" })).body.message;

    assert.deepEqual(await listIds(a), [friend.user._id]);
    assert.equal((await as(a).get(`/users/${stranger.user._id}`)).status, 403);
    assert.equal((await as(a).get(`/users/${friend.user._id}`)).status, 200);
    assert.equal((await as(a).get(`/users/${a.user._id}`)).status, 200); // me
    assert.equal((await as(a).post(`/conversations/${stranger.user._id}/messages`, { text: "hi" })).status, 403);
    assert.equal((await as(stranger).get(`/conversations/${a.user._id}/messages`)).status, 403);
    assert.equal((await as(a).post(`/conversations/${a.user._id}/messages`, { text: "note" })).status, 201);

    // After unfriending, old messages can't be reacted to either
    await as(a).del(`/friends/${friend.user._id}`);
    assert.equal((await as(friend).put(`/messages/${m._id}/reaction`, { emoji: "👍" })).status, 403);
  });

  test("search: username prefix or exact email, no emails exposed, with relationship", async () => {
    const me = await h.registerUser({ username: "me", email: "me@example.com" });
    const friend = await h.registerUser({ username: "Sara", email: "sara@example.com" });
    const asked = await h.registerUser({ username: "Samir", email: "samir@example.com" });
    const asker = await h.registerUser({ username: "Salma", email: "salma@example.com" });
    const other = await h.registerUser({ username: "Sam_100%", email: "sam@example.com" });
    await h.registerUser({ username: "Tom", email: "tom@example.com" });
    await h.befriend(me, friend);
    const outgoing = (await request(me, asked)).body.request._id;
    const incoming = (await request(asker, me)).body.request._id;

    const res = await as(me).get("/users/search?q=sa");
    assert.equal(res.status, 200);
    assert.deepEqual(
      res.body.users.map((u) => [u.username, u.relationship, u.requestId]),
      [
        ["Salma", "incoming", incoming],
        ["Sam_100%", "none", null],
        ["Samir", "outgoing", outgoing],
        ["Sara", "friend", null],
      ],
    );
    assert.ok(res.body.users.every((u) => u.email === undefined));
    assert.deepEqual(Object.keys(res.body.users[0]).sort(), ["_id", "profilePhoto", "relationship", "requestId", "username"]);

    const byEmail = await as(me).get("/users/search").query({ q: "SAM@example.com" });
    assert.deepEqual(byEmail.body.users.map((u) => u._id), [other.user._id]);
    assert.deepEqual((await as(me).get("/users/search").query({ q: "sam@exam" })).body.users, []); // partial email: nothing
    assert.deepEqual((await as(me).get("/users/search?q=s")).body.users, []); // too short
    assert.deepEqual((await as(me).get("/users/search").query({ q: "me" })).body.users, []); // never myself
    // LIKE wildcards are literal
    assert.deepEqual((await as(me).get("/users/search").query({ q: "%a" })).body.users, []);
    assert.deepEqual((await as(me).get("/users/search").query({ q: "Sam_" })).body.users.map((u) => u.username), ["Sam_100%"]);
  });
});

describe("live updates", () => {
  test("request, accept, decline and unfriend events reach the right people", async () => {
    const a = await h.registerUser({ username: "Ana" });
    const b = await h.registerUser({ username: "Ben" });
    const c = await h.registerUser();
    const [sa, sb, sc] = await Promise.all([connect(a.token), connect(b.token), connect(c.token)]);
    const seenByC = h.record(sc);

    const gotRequest = h.waitFor(sb, "friends:request");
    const sent = (await request(a, b)).body.request;
    assert.deepEqual((await gotRequest).request, { _id: sent._id, user: profile(a), createdAt: sent.createdAt });

    const aAccepted = h.waitFor(sa, "friends:accepted");
    const bAccepted = h.waitFor(sb, "friends:accepted");
    const aPresence = h.waitFor(sa, "presence:update");
    await as(b).post(`/friends/requests/${sent._id}/accept`);
    assert.deepEqual(await aAccepted, { user: profile(b), by: b.user._id });
    assert.deepEqual(await bAccepted, { user: profile(a), by: b.user._id });
    assert.deepEqual(await aPresence, { userId: b.user._id, online: true });

    const aRemoved = h.waitFor(sa, "friends:removed");
    const bRemoved = h.waitFor(sb, "friends:removed");
    await as(a).del(`/friends/${b.user._id}`);
    assert.deepEqual(await aRemoved, { userId: b.user._id });
    assert.deepEqual(await bRemoved, { userId: a.user._id });

    const id = (await request(b, a)).body.request._id;
    const declined = h.waitFor(sb, "friends:request-removed");
    await as(a).del(`/friends/requests/${id}`);
    assert.deepEqual(await declined, { _id: id });

    await h.sleep(150);
    assert.equal(seenByC.filter((e) => e.event.startsWith("friends")).length, 0);
  });

  test("presence is shared with friends only", async () => {
    const a = await h.registerUser();
    const friend = await h.registerUser();
    const stranger = await h.registerUser();
    await h.befriend(a, friend);
    const sf = await connect(friend.token);
    const ss = await connect(stranger.token);
    const strangerEvents = h.record(ss);

    const online = h.waitFor(sf, "presence:update");
    const listPromise = new Promise((resolve) => {
      const s = require("socket.io-client").io(sf.io.uri, { auth: { token: a.token }, transports: ["websocket"], reconnection: false, forceNew: true });
      sockets.push(s);
      s.once("presence:list", resolve);
    });
    const list = await listPromise;
    assert.deepEqual(list.sort(), [a.user._id, friend.user._id].sort()); // stranger is online but not listed
    assert.deepEqual(await online, { userId: a.user._id, online: true });

    await h.sleep(150);
    assert.equal(strangerEvents.filter((e) => e.event === "presence:update").length, 0);
  });

  test("strangers cannot call each other", async () => {
    const a = await h.registerUser();
    const b = await h.registerUser();
    const [sa, sb] = await Promise.all([connect(a.token), connect(b.token)]);
    const bEvents = h.record(sb);
    const ended = h.waitFor(sa, "call:ended");
    sa.emit("call:start", { to: b.user._id, type: "audio", signal: {} });
    assert.deepEqual(await ended, { from: b.user._id });
    await h.sleep(100);
    assert.equal(bEvents.filter((e) => e.event === "call:incoming").length, 0);
  });

  test("deleting an account tells its friends", async () => {
    const a = await h.registerUser();
    const b = await h.registerUser();
    await h.befriend(a, b);
    const sb = await connect(b.token);
    const removed = h.waitFor(sb, "friends:removed");
    await as(a).del("/users/me");
    assert.deepEqual(await removed, { userId: a.user._id });
    assert.equal(await h.prisma().friendship.count(), 0);
  });
});

test("migration backfill: people who already chatted become friends", async () => {
  const a = await h.registerUser();
  const b = await h.registerUser();
  const c = await h.registerUser();
  const db = h.prisma();
  // Messages written directly (as if they existed before the friendships migration)
  await db.message.create({ data: { senderId: b.user._id, receiverId: a.user._id, content: "first", createdAt: new Date("2024-01-01") } });
  await db.message.create({ data: { senderId: a.user._id, receiverId: b.user._id, content: "reply", createdAt: new Date("2024-01-02") } });
  await db.message.create({ data: { senderId: c.user._id, receiverId: c.user._id, content: "note to self" } });

  const dir = path.join(__dirname, "../prisma/migrations/20261207230000_friendships/migration.sql");
  const backfill = fs.readFileSync(dir, "utf8").split("-- Backfill")[1].split("\n").slice(1).join("\n");
  await db.$executeRawUnsafe(backfill);
  await db.$executeRawUnsafe(backfill); // idempotent

  const rows = await db.friendship.findMany();
  assert.equal(rows.length, 1);
  assert.equal(rows[0].status, "ACCEPTED");
  assert.equal(rows[0].requesterId, b.user._id); // sent the first message
  assert.deepEqual(await listIds(a), [b.user._id]);
});
