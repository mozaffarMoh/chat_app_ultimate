const { test, describe, before, after, beforeEach } = require("node:test");
const assert = require("node:assert/strict");
const h = require("./helpers");

before(h.setup);
after(h.teardown);
beforeEach(h.resetDb);

const url = (id) => `/conversations/${id}/messages`;
const send = (token, to, body) => h.api().post(url(to)).set(h.auth(token)).send(body);
const list = (token, withId, query = {}) => h.api().get(url(withId)).query(query).set(h.auth(token));
const AUDIO = "data:audio/webm;codecs=opus;base64," + Buffer.alloc(2048).toString("base64");

describe("POST /conversations/:userId/messages", () => {
  test("sends a trimmed text message", async () => {
    const a = await h.registerFriend();
    const b = await h.registerFriend();
    const res = await send(a.token, b.user._id, { text: "  hello  " });
    assert.equal(res.status, 201);
    const m = res.body.message;
    assert.deepEqual(Object.keys(m).sort(), [
      "_id",
      "duration",
      "editedAt",
      "isAudio",
      "message",
      "reactions",
      "read",
      "receiver",
      "replyTo",
      "sender",
      "timestamp",
    ]);
    assert.equal(m.replyTo, null);
    assert.deepEqual(m.reactions, []);
    assert.equal(m.message, "hello");
    assert.equal(m.sender, a.user._id);
    assert.equal(m.receiver, b.user._id);
    assert.equal(m.isAudio, false);
    assert.equal(m.read, false);
    assert.equal(m.editedAt, null);
    assert.ok(!Number.isNaN(Date.parse(m.timestamp)));
  });

  test("sends an audio message with duration", async () => {
    const a = await h.registerFriend();
    const b = await h.registerFriend();
    const res = await send(a.token, b.user._id, { audio: AUDIO, duration: 3.5 });
    assert.equal(res.status, 201);
    assert.equal(res.body.message.isAudio, true);
    assert.equal(res.body.message.duration, 3.5);
    assert.equal(res.body.message.message, AUDIO);
  });

  test("validation: empty, too long, bad audio, oversized audio", async () => {
    const a = await h.registerFriend();
    const b = await h.registerFriend();
    assert.equal((await send(a.token, b.user._id, { text: "   " })).status, 400);
    assert.equal((await send(a.token, b.user._id, {})).status, 400);
    assert.equal((await send(a.token, b.user._id, { text: "x".repeat(5001) })).status, 400);
    assert.equal((await send(a.token, b.user._id, { audio: "data:image/png;base64,AAAA" })).status, 400);
    const huge = "data:audio/webm;base64," + Buffer.alloc(9 * 1024 * 1024).toString("base64");
    assert.equal((await send(a.token, b.user._id, { audio: huge })).status, 413);
  });

  test("404 for missing receiver, 400 for malformed id", async () => {
    const a = await h.registerFriend();
    assert.equal((await send(a.token, "507f1f77bcf86cd799439011", { text: "hi" })).status, 404);
    assert.equal((await send(a.token, "bad", { text: "hi" })).status, 400);
  });

  test("notes to self are allowed and already read", async () => {
    const a = await h.registerFriend();
    const res = await send(a.token, a.user._id, { text: "note" });
    assert.equal(res.status, 201);
    assert.equal(res.body.message.read, true);
    const got = await list(a.token, a.user._id);
    assert.equal(got.body.messages.length, 1);
    assert.equal(got.body.messages[0].message, "note");
  });
});

describe("GET /conversations/:userId/messages", () => {
  test("returns only this conversation, ascending, with before-cursor pagination", async () => {
    const a = await h.registerFriend();
    const b = await h.registerFriend();
    const c = await h.registerFriend();
    for (let i = 1; i <= 7; i++) {
      await send(i % 2 ? a.token : b.token, i % 2 ? b.user._id : a.user._id, { text: `m${i}` });
    }
    await send(c.token, a.user._id, { text: "other convo" });

    const page1 = await list(a.token, b.user._id, { limit: 3 });
    assert.equal(page1.status, 200);
    assert.deepEqual(page1.body.messages.map((m) => m.message), ["m5", "m6", "m7"]);
    assert.equal(page1.body.hasMore, true);

    const page2 = await list(a.token, b.user._id, { limit: 3, before: page1.body.messages[0]._id });
    assert.deepEqual(page2.body.messages.map((m) => m.message), ["m2", "m3", "m4"]);
    assert.equal(page2.body.hasMore, true);

    const page3 = await list(a.token, b.user._id, { limit: 3, before: page2.body.messages[0]._id });
    assert.deepEqual(page3.body.messages.map((m) => m.message), ["m1"]);
    assert.equal(page3.body.hasMore, false);

    // Same conversation seen from b's side.
    const fromB = await list(b.token, a.user._id);
    assert.equal(fromB.body.messages.length, 7);
    assert.equal(fromB.body.hasMore, false);
  });

  test("marks incoming messages as read (only the ones sent to me)", async () => {
    const a = await h.registerFriend();
    const b = await h.registerFriend();
    await send(b.token, a.user._id, { text: "to a" });
    await send(a.token, b.user._id, { text: "to b" });

    const res = await list(a.token, b.user._id);
    const byText = Object.fromEntries(res.body.messages.map((m) => [m.message, m]));
    assert.equal(byText["to a"].read, true);
    assert.equal(byText["to b"].read, false);

    const fromB = await list(b.token, a.user._id);
    const byTextB = Object.fromEntries(fromB.body.messages.map((m) => [m.message, m]));
    assert.equal(byTextB["to b"].read, true);
  });

  test("400 for malformed before cursor", async () => {
    const a = await h.registerFriend();
    const b = await h.registerFriend();
    assert.equal((await list(a.token, b.user._id, { before: "x" })).status, 400);
  });
});

describe("PATCH/DELETE /messages/:id", () => {
  test("sender can edit text; editedAt is set", async () => {
    const a = await h.registerFriend();
    const b = await h.registerFriend();
    const { body } = await send(a.token, b.user._id, { text: "typo" });
    const res = await h
      .api()
      .patch(`/messages/${body.message._id}`)
      .set(h.auth(a.token))
      .send({ text: "fixed" });
    assert.equal(res.status, 200);
    assert.equal(res.body.message.message, "fixed");
    assert.ok(res.body.message.editedAt);
  });

  test("non-sender gets 403 on edit and delete", async () => {
    const a = await h.registerFriend();
    const b = await h.registerFriend();
    const { body } = await send(a.token, b.user._id, { text: "mine" });
    const id = body.message._id;
    assert.equal((await h.api().patch(`/messages/${id}`).set(h.auth(b.token)).send({ text: "hacked" })).status, 403);
    assert.equal((await h.api().delete(`/messages/${id}`).set(h.auth(b.token))).status, 403);
  });

  test("audio messages cannot be edited (400) but can be deleted", async () => {
    const a = await h.registerFriend();
    const b = await h.registerFriend();
    const { body } = await send(a.token, b.user._id, { audio: AUDIO, duration: 1 });
    const id = body.message._id;
    assert.equal((await h.api().patch(`/messages/${id}`).set(h.auth(a.token)).send({ text: "x" })).status, 400);
    assert.equal((await h.api().delete(`/messages/${id}`).set(h.auth(a.token))).status, 204);
    const after = await list(a.token, b.user._id);
    assert.equal(after.body.messages.length, 0);
  });

  test("edit validation and 404s", async () => {
    const a = await h.registerFriend();
    const b = await h.registerFriend();
    const { body } = await send(a.token, b.user._id, { text: "x" });
    assert.equal((await h.api().patch(`/messages/${body.message._id}`).set(h.auth(a.token)).send({ text: "" })).status, 400);
    assert.equal((await h.api().patch("/messages/507f1f77bcf86cd799439011").set(h.auth(a.token)).send({ text: "y" })).status, 404);
    assert.equal((await h.api().delete("/messages/507f1f77bcf86cd799439011").set(h.auth(a.token))).status, 404);
    assert.equal((await h.api().delete("/messages/bad").set(h.auth(a.token))).status, 400);
  });
});
