const { test, describe, before, after, beforeEach } = require("node:test");
const assert = require("node:assert/strict");
const h = require("./helpers");

before(h.setup);
after(h.teardown);
beforeEach(h.resetDb);

const send = (token, to, text) =>
  h.api().post(`/conversations/${to}/messages`).set(h.auth(token)).send({ text });

describe("GET /users", () => {
  test("requires auth", async () => {
    assert.equal((await h.api().get("/users")).status, 401);
  });

  test("lists my friends (never me), with pagination", async () => {
    const me = await h.registerFriend({ username: "me" });
    for (let i = 0; i < 5; i++) await h.registerFriend({ username: `other${i}` });

    const page1 = await h.api().get("/users?limit=2&page=1").set(h.auth(me.token));
    assert.equal(page1.status, 200);
    assert.equal(page1.body.total, 5);
    assert.equal(page1.body.users.length, 2);
    assert.equal(page1.body.page, 1);
    assert.equal(page1.body.hasMore, true);
    assert.ok(page1.body.users.every((u) => u._id !== me.user._id));

    const page3 = await h.api().get("/users?limit=2&page=3").set(h.auth(me.token));
    assert.equal(page3.body.users.length, 1);
    assert.equal(page3.body.hasMore, false);

    const ids = new Set();
    for (const p of [1, 2, 3]) {
      const res = await h.api().get(`/users?limit=2&page=${p}`).set(h.auth(me.token));
      res.body.users.forEach((u) => ids.add(u._id));
    }
    assert.equal(ids.size, 5);
  });

  test("list users have the ListUser shape and no secrets", async () => {
    const me = await h.registerFriend();
    await h.registerFriend({ username: "zed" });
    const res = await h.api().get("/users").set(h.auth(me.token));
    assert.deepEqual(Object.keys(res.body.users[0]).sort(), [
      "_id",
      "email",
      "isGoogle",
      "lastMessageAt",
      "profilePhoto",
      "unreadCount",
      "username",
    ]);
    assert.equal(typeof res.body.users[0]._id, "string");
    assert.equal(res.body.users[0].unreadCount, 0);
    assert.equal(res.body.users[0].lastMessageAt, null);
  });

  test("search is a case-insensitive, regex-escaped username prefix", async () => {
    const me = await h.registerFriend({ username: "me" });
    await h.registerFriend({ username: "Alice" });
    await h.registerFriend({ username: "alfred" });
    await h.registerFriend({ username: "bob" });
    await h.registerFriend({ username: "a.*weird" });

    const al = await h.api().get("/users?search=AL").set(h.auth(me.token));
    assert.deepEqual(al.body.users.map((u) => u.username).sort(), ["Alice", "alfred"]);
    assert.equal(al.body.total, 2);

    const regex = await h.api().get("/users").query({ search: "a.*" }).set(h.auth(me.token));
    assert.deepEqual(regex.body.users.map((u) => u.username), ["a.*weird"]);

    const evil = await h.api().get("/users").query({ search: "(((" }).set(h.auth(me.token));
    assert.equal(evil.status, 200);
    assert.equal(evil.body.users.length, 0);
  });

  test("unreadCount and sort by most recent conversation", async () => {
    const me = await h.registerFriend({ username: "me" });
    const alice = await h.registerFriend({ username: "alice" });
    const bob = await h.registerFriend({ username: "bob" });
    await h.registerFriend({ username: "carol" });

    await send(alice.token, me.user._id, "hi 1");
    await send(alice.token, me.user._id, "hi 2");
    await send(me.token, alice.user._id, "my reply"); // mine, not unread for me
    await send(bob.token, me.user._id, "yo");

    const res = await h.api().get("/users").set(h.auth(me.token));
    const names = res.body.users.map((u) => u.username);
    assert.deepEqual(names, ["bob", "alice", "carol"]);
    const byName = Object.fromEntries(res.body.users.map((u) => [u.username, u]));
    assert.equal(byName.alice.unreadCount, 2);
    assert.equal(byName.bob.unreadCount, 1);
    assert.equal(byName.carol.unreadCount, 0);
    assert.ok(byName.bob.lastMessageAt);

    // Opening the conversation marks alice's messages read.
    await h.api().get(`/conversations/${alice.user._id}/messages`).set(h.auth(me.token));
    const after = await h.api().get("/users").set(h.auth(me.token));
    assert.equal(after.body.users.find((u) => u.username === "alice").unreadCount, 0);
  });

  test("rows migrated from MongoDB (ObjectId-style ids) work through the API", async () => {
    const me = await h.registerFriend();
    const legacyId = "65f1c0ffee0000000000abcd";
    await h.prisma().user.create({ data: { id: legacyId, username: "legacy", email: "legacy@example.com" } });
    await h.prisma().message.create({
      data: { id: "65f1c0ffee0000000000beef", senderId: legacyId, receiverId: me.user._id, content: "old", read: true },
    });
    await h.befriend(me, { user: { _id: legacyId } });

    const list = await h.api().get("/users").set(h.auth(me.token));
    const legacy = list.body.users.find((u) => u._id === legacyId);
    assert.equal(legacy.unreadCount, 0);
    assert.ok(legacy.lastMessageAt);

    const one = await h.api().get(`/users/${legacyId}`).set(h.auth(me.token));
    assert.equal(one.status, 200);
    const msgs = await h.api().get(`/conversations/${legacyId}/messages`).set(h.auth(me.token));
    assert.deepEqual(msgs.body.messages.map((m) => m._id), ["65f1c0ffee0000000000beef"]);
  });
});

describe("GET /users/:id", () => {
  test("returns a public user", async () => {
    const me = await h.registerFriend();
    const other = await h.registerFriend();
    const res = await h.api().get(`/users/${other.user._id}`).set(h.auth(me.token));
    assert.equal(res.status, 200);
    assert.deepEqual(res.body.user, other.user);
  });

  test("404 for unknown, 400 for malformed id", async () => {
    const me = await h.registerFriend();
    assert.equal((await h.api().get("/users/507f1f77bcf86cd799439011").set(h.auth(me.token))).status, 404);
    assert.equal((await h.api().get("/users/not-an-id").set(h.auth(me.token))).status, 400);
  });
});

describe("PATCH /users/me", () => {
  test("updates username and photo; empty photo removes it", async () => {
    const photo = "data:image/png;base64," + Buffer.alloc(100).toString("base64");
    const me = await h.registerFriend({ profilePhoto: photo });
    const res = await h
      .api()
      .patch("/users/me")
      .set(h.auth(me.token))
      .send({ username: "Renamed", profilePhoto: "" });
    assert.equal(res.status, 200);
    assert.equal(res.body.user.username, "Renamed");
    assert.equal(res.body.user.profilePhoto, "");
  });

  test("only provided fields change", async () => {
    const me = await h.registerFriend({ username: "keepme" });
    const res = await h.api().patch("/users/me").set(h.auth(me.token)).send({});
    assert.equal(res.status, 200);
    assert.equal(res.body.user.username, "keepme");
  });

  test("password change rules", async () => {
    const me = await h.registerFriend();
    const patch = (body) => h.api().patch("/users/me").set(h.auth(me.token)).send(body);

    assert.equal((await patch({ newPassword: "newpass1" })).status, 400);
    assert.equal((await patch({ currentPassword: "secret123" })).status, 400);
    const wrong = await patch({ currentPassword: "wrongpw", newPassword: "newpass1" });
    assert.equal(wrong.status, 400);
    assert.match(wrong.body.message, /incorrect/);
    assert.equal((await patch({ currentPassword: "secret123", newPassword: "123" })).status, 400);

    const ok = await patch({ currentPassword: "secret123", newPassword: "newpass1" });
    assert.equal(ok.status, 200);

    const login = await h.api().post("/auth/login").send({ email: me.user.email, password: "newpass1" });
    assert.equal(login.status, 200);
    const oldLogin = await h.api().post("/auth/login").send({ email: me.user.email, password: "secret123" });
    assert.equal(oldLogin.status, 401);
  });

  test("google users cannot change password", async () => {
    const google = await h.prisma().user.create({ data: { username: "g", email: "g@gmail.com", isGoogle: true } });
    const { signToken } = require("../src/utils/tokens");
    const token = signToken(google.id);
    const res = await h
      .api()
      .patch("/users/me")
      .set(h.auth(token))
      .send({ currentPassword: "x", newPassword: "newpass1" });
    assert.equal(res.status, 400);
    assert.match(res.body.message, /Google/);
  });

  test("rejects invalid username and oversized photo", async () => {
    const me = await h.registerFriend();
    assert.equal((await h.api().patch("/users/me").set(h.auth(me.token)).send({ username: " " })).status, 400);
    const big = "data:image/jpeg;base64," + Buffer.alloc(300 * 1024).toString("base64");
    assert.equal((await h.api().patch("/users/me").set(h.auth(me.token)).send({ profilePhoto: big })).status, 413);
  });
});

describe("DELETE /users/me", () => {
  test("deletes the user, all their messages, and revokes the token", async () => {
    const me = await h.registerFriend();
    const alice = await h.registerFriend();
    const bob = await h.registerFriend();
    await send(me.token, alice.user._id, "to alice");
    await send(alice.token, me.user._id, "to me");
    await send(alice.token, bob.user._id, "unrelated");

    const res = await h.api().delete("/users/me").set(h.auth(me.token));
    assert.equal(res.status, 204);

    const id = me.user._id;
    assert.equal(await h.prisma().user.count({ where: { id } }), 0);
    assert.equal(await h.prisma().message.count({ where: { OR: [{ senderId: id }, { receiverId: id }] } }), 0);
    assert.equal(await h.prisma().message.count(), 1);
    assert.equal((await h.api().get("/auth/me").set(h.auth(me.token))).status, 401);
  });
});
