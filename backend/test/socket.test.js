const { test, describe, before, after, beforeEach, afterEach } = require("node:test");
const assert = require("node:assert/strict");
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

const send = (token, to, text) =>
  h.api().post(`/conversations/${to}/messages`).set(h.auth(token)).send({ text });

describe("socket auth", () => {
  test("rejects missing, invalid, and revoked tokens", async () => {
    await assert.rejects(h.connectSocket(undefined), /Unauthorized/);
    await assert.rejects(h.connectSocket("garbage"), /Unauthorized/);

    const u = await h.registerFriend();
    await h.api().post("/auth/logout").set(h.auth(u.token));
    await assert.rejects(h.connectSocket(u.token), /Unauthorized/);
  });

  test("accepts a valid token", async () => {
    const u = await h.registerFriend();
    const s = await connect(u.token);
    assert.equal(s.connected, true);
  });
});

describe("message events", () => {
  test("message:new goes only to sender and receiver", async () => {
    const a = await h.registerFriend();
    const b = await h.registerFriend();
    const c = await h.registerFriend();
    const [sa, sb, sc] = await Promise.all([connect(a.token), connect(b.token), connect(c.token)]);
    const seenByC = h.record(sc);

    const toB = h.waitFor(sb, "message:new");
    const toA = h.waitFor(sa, "message:new");
    const res = await send(a.token, b.user._id, "hello b");
    const [gotB, gotA] = await Promise.all([toB, toA]);
    assert.deepEqual(gotB.message, res.body.message);
    assert.deepEqual(gotA.message, res.body.message);

    await h.sleep(150);
    assert.equal(seenByC.filter((e) => e.event.startsWith("message")).length, 0);
  });

  test("notes to self are delivered once", async () => {
    const a = await h.registerFriend();
    const sa = await connect(a.token);
    const events = h.record(sa);
    await send(a.token, a.user._id, "note");
    await h.sleep(150);
    assert.equal(events.filter((e) => e.event === "message:new").length, 1);
  });

  test("message:updated, message:deleted and messages:read", async () => {
    const a = await h.registerFriend();
    const b = await h.registerFriend();
    const [sa, sb] = await Promise.all([connect(a.token), connect(b.token)]);
    const { body } = await send(a.token, b.user._id, "orig");
    const id = body.message._id;

    const updated = h.waitFor(sb, "message:updated");
    await h.api().patch(`/messages/${id}`).set(h.auth(a.token)).send({ text: "edited" });
    assert.equal((await updated).message.message, "edited");

    const read = h.waitFor(sa, "messages:read");
    await h.api().get(`/conversations/${a.user._id}/messages`).set(h.auth(b.token));
    assert.deepEqual(await read, { by: b.user._id, with: a.user._id });

    const deleted = h.waitFor(sb, "message:deleted");
    await h.api().delete(`/messages/${id}`).set(h.auth(a.token));
    assert.deepEqual(await deleted, { _id: id, sender: a.user._id, receiver: b.user._id });
  });

  test("messages:read is not emitted when nothing was unread", async () => {
    const a = await h.registerFriend();
    const b = await h.registerFriend();
    const sa = await connect(a.token);
    const events = h.record(sa);
    await h.api().get(`/conversations/${a.user._id}/messages`).set(h.auth(b.token));
    await h.sleep(150);
    assert.equal(events.filter((e) => e.event === "messages:read").length, 0);
  });
});

describe("calls", () => {
  test("call:start is relayed only to the target with server-filled identity", async () => {
    const a = await h.registerFriend({ username: "Caller" });
    const b = await h.registerFriend();
    const c = await h.registerFriend();
    const [sa, sb, sc] = await Promise.all([connect(a.token), connect(b.token), connect(c.token)]);
    const seenByC = h.record(sc);

    const incoming = h.waitFor(sb, "call:incoming");
    sa.emit("call:start", { to: b.user._id, type: "video", signal: { sdp: "offer" }, name: "Spoofed", from: c.user._id });
    const call = await incoming;
    assert.deepEqual(call, {
      from: a.user._id,
      name: "Caller",
      profilePhoto: "",
      type: "video",
      signal: { sdp: "offer" },
    });

    const accepted = h.waitFor(sa, "call:accepted");
    sb.emit("call:answer", { to: a.user._id, signal: { sdp: "answer" } });
    assert.deepEqual(await accepted, { from: b.user._id, signal: { sdp: "answer" } });

    const ended = h.waitFor(sb, "call:ended");
    sa.emit("call:end", { to: b.user._id });
    assert.deepEqual(await ended, { from: a.user._id });

    await h.sleep(150);
    assert.equal(seenByC.filter((e) => e.event.startsWith("call")).length, 0);
  });

  test("unknown call type defaults to audio", async () => {
    const a = await h.registerFriend();
    const b = await h.registerFriend();
    const [sa, sb] = await Promise.all([connect(a.token), connect(b.token)]);
    const incoming = h.waitFor(sb, "call:incoming");
    sa.emit("call:start", { to: b.user._id, type: "hologram", signal: {} });
    assert.equal((await incoming).type, "audio");
  });

  test("calling an offline user immediately ends the call", async () => {
    const a = await h.registerFriend();
    const b = await h.registerFriend();
    const sa = await connect(a.token);
    const ended = h.waitFor(sa, "call:ended");
    sa.emit("call:start", { to: b.user._id, type: "audio", signal: {} });
    assert.deepEqual(await ended, { from: b.user._id });
  });
});

describe("presence", () => {
  test("presence:list on connect and presence:update on first connect / last disconnect", async () => {
    const a = await h.registerFriend();
    const b = await h.registerFriend();
    const sa = await connect(a.token);

    const onlineUpdate = h.waitFor(sa, "presence:update");
    const listPromise = new Promise((resolve) => {
      const s = require("socket.io-client").io(sa.io.uri, {
        auth: { token: b.token },
        transports: ["websocket"],
        reconnection: false,
        forceNew: true,
      });
      sockets.push(s);
      s.once("presence:list", (list) => resolve({ s, list }));
    });
    const { s: sb1, list } = await listPromise;
    assert.deepEqual(list.sort(), [a.user._id, b.user._id].sort());
    assert.deepEqual(await onlineUpdate, { userId: b.user._id, online: true });

    // A second tab for b must not re-announce, and closing one tab keeps b online.
    const events = h.record(sa);
    const sb2 = await connect(b.token);
    sb2.close();
    await h.sleep(150);
    assert.equal(events.filter((e) => e.event === "presence:update").length, 0);

    const offline = h.waitFor(sa, "presence:update");
    sb1.close();
    assert.deepEqual(await offline, { userId: b.user._id, online: false });
  });

  test("logout disconnects the user's sockets", async () => {
    const a = await h.registerFriend();
    const sa = await connect(a.token);
    const disconnected = h.waitFor(sa, "disconnect");
    await h.api().post("/auth/logout").set(h.auth(a.token));
    assert.equal(await disconnected, "io server disconnect");
  });
});
