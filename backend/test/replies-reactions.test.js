const { test, describe, before, after, beforeEach } = require("node:test");
const assert = require("node:assert/strict");
const h = require("./helpers");

before(h.setup);
after(h.teardown);
beforeEach(h.resetDb);

const send = (token, to, body) => h.api().post(`/conversations/${to}/messages`).set(h.auth(token)).send(body);
const list = (token, withId) => h.api().get(`/conversations/${withId}/messages`).set(h.auth(token));
const react = (token, id, emoji) => h.api().put(`/messages/${id}/reaction`).set(h.auth(token)).send({ emoji });
const unreact = (token, id) => h.api().delete(`/messages/${id}/reaction`).set(h.auth(token));
const AUDIO = "data:audio/webm;base64," + Buffer.alloc(1024).toString("base64");

async function pair() {
  const a = await h.registerFriend();
  const b = await h.registerFriend();
  return { a, b };
}

describe("replies", () => {
  test("reply includes a preview of the original, in responses and history", async () => {
    const { a, b } = await pair();
    const original = (await send(a.token, b.user._id, { text: "Lunch at 1?" })).body.message;
    const res = await send(b.token, a.user._id, { text: "Sure!", replyTo: original._id });
    assert.equal(res.status, 201);
    assert.deepEqual(res.body.message.replyTo, { _id: original._id, sender: a.user._id, message: "Lunch at 1?", isAudio: false });

    const history = (await list(a.token, b.user._id)).body.messages;
    assert.deepEqual(history[1].replyTo, res.body.message.replyTo);
    assert.equal(history[0].replyTo, null);
  });

  test("voice message previews carry no audio data and long text is truncated", async () => {
    const { a, b } = await pair();
    const voice = (await send(a.token, b.user._id, { audio: AUDIO, duration: 2 })).body.message;
    const long = (await send(a.token, b.user._id, { text: "x".repeat(1000) })).body.message;
    const r1 = (await send(b.token, a.user._id, { text: "nice", replyTo: voice._id })).body.message;
    const r2 = (await send(b.token, a.user._id, { text: "ok", replyTo: long._id })).body.message;
    assert.deepEqual(r1.replyTo, { _id: voice._id, sender: a.user._id, message: "", isAudio: true });
    assert.equal(r2.replyTo.message.length, 200);
  });

  test("cannot reply to a message from another conversation or a bad id", async () => {
    const { a, b } = await pair();
    const c = await h.registerFriend();
    const elsewhere = (await send(a.token, c.user._id, { text: "secret" })).body.message;
    const res = await send(b.token, a.user._id, { text: "hi", replyTo: elsewhere._id });
    assert.equal(res.status, 400);
    assert.equal((await send(b.token, a.user._id, { text: "hi", replyTo: "nope" })).status, 400);
  });

  test("deleting the original keeps the reply but clears its preview", async () => {
    const { a, b } = await pair();
    const original = (await send(a.token, b.user._id, { text: "oops" })).body.message;
    const reply = (await send(b.token, a.user._id, { text: "what?", replyTo: original._id })).body.message;
    assert.equal((await h.api().delete(`/messages/${original._id}`).set(h.auth(a.token))).status, 204);
    const history = (await list(b.token, a.user._id)).body.messages;
    assert.equal(history.length, 1);
    assert.equal(history[0]._id, reply._id);
    assert.equal(history[0].replyTo, null);
  });
});

describe("reactions", () => {
  test("both participants can react; one reaction per user, replace and remove", async () => {
    const { a, b } = await pair();
    const m = (await send(a.token, b.user._id, { text: "Big news" })).body.message;

    let res = await react(b.token, m._id, "❤️");
    assert.equal(res.status, 200);
    assert.deepEqual(res.body.reactions, [{ user: b.user._id, emoji: "❤️" }]);

    res = await react(a.token, m._id, "👍🏽");
    assert.deepEqual(res.body.reactions.map((r) => r.emoji), ["❤️", "👍🏽"]);

    res = await react(b.token, m._id, "😂"); // replaces b's heart
    assert.deepEqual(res.body.reactions, [{ user: a.user._id, emoji: "👍🏽" }, { user: b.user._id, emoji: "😂" }]);

    res = await unreact(a.token, m._id);
    assert.deepEqual(res.body.reactions, [{ user: b.user._id, emoji: "😂" }]);
    assert.equal((await unreact(a.token, m._id)).status, 200); // idempotent

    const history = (await list(a.token, b.user._id)).body.messages;
    assert.deepEqual(history[0].reactions, [{ user: b.user._id, emoji: "😂" }]);
  });

  test("accepts emoji sequences and rejects anything else", async () => {
    const { a, b } = await pair();
    const m = (await send(a.token, b.user._id, { text: "hi" })).body.message;
    for (const ok of ["👍", "❤️", "👩‍👩‍👧", "🇸🇾", "1️⃣", "🫶🏻"]) {
      assert.equal((await react(b.token, m._id, ok)).status, 200, ok);
    }
    for (const bad of ["", "a", "lol", "👍👎x", "1", 5, null, "😀".repeat(20)]) {
      assert.equal((await react(b.token, m._id, bad)).status, 400, String(bad));
    }
  });

  test("outsiders cannot react or see the message", async () => {
    const { a, b } = await pair();
    const c = await h.registerFriend();
    const m = (await send(a.token, b.user._id, { text: "private" })).body.message;
    assert.equal((await react(c.token, m._id, "👍")).status, 404);
    assert.equal((await unreact(c.token, m._id)).status, 404);
    assert.equal((await react(a.token, "bad-id", "👍")).status, 400);
  });

  test("reaction changes are pushed to both users over the socket", async () => {
    const { a, b } = await pair();
    const m = (await send(a.token, b.user._id, { text: "ping" })).body.message;
    const sa = await h.connectSocket(a.token);
    const sb = await h.connectSocket(b.token);
    try {
      const [ea, eb] = await Promise.all([
        h.waitFor(sa, "message:reactions"),
        h.waitFor(sb, "message:reactions"),
        react(b.token, m._id, "🔥"),
      ]);
      const expected = { _id: m._id, sender: a.user._id, receiver: b.user._id, reactions: [{ user: b.user._id, emoji: "🔥" }] };
      assert.deepEqual(ea, expected);
      assert.deepEqual(eb, expected);
    } finally {
      sa.close();
      sb.close();
    }
  });

  test("reactions are removed with the message or the reacting user", async () => {
    const { a, b } = await pair();
    const m = (await send(a.token, b.user._id, { text: "x" })).body.message;
    await react(b.token, m._id, "👍");
    await h.api().delete("/users/me").set(h.auth(b.token));
    assert.equal(await h.prisma().messageReaction.count(), 0);
  });
});
