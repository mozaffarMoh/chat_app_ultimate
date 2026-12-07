const { test, describe, before, after, beforeEach, mock } = require("node:test");
const assert = require("node:assert/strict");
const h = require("./helpers");

before(h.setup);
after(h.teardown);
beforeEach(h.resetDb);

describe("POST /auth/register", () => {
  test("creates a user and returns token + public user", async () => {
    const res = await h
      .api()
      .post("/auth/register")
      .send({ username: "  Alice ", email: "Alice@Example.com", password: "secret123" });
    assert.equal(res.status, 201);
    assert.ok(res.body.token);
    assert.deepEqual(Object.keys(res.body.user).sort(), [
      "_id",
      "email",
      "isGoogle",
      "profilePhoto",
      "username",
    ]);
    assert.equal(res.body.user.username, "Alice");
    assert.equal(res.body.user.email, "alice@example.com");
    assert.equal(res.body.user.isGoogle, false);
  });

  test("rejects duplicate email (case-insensitive) with 409", async () => {
    await h.registerUser({ email: "dupe@example.com" });
    const res = await h
      .api()
      .post("/auth/register")
      .send({ username: "x2", email: "DUPE@example.com", password: "secret123" });
    assert.equal(res.status, 409);
    assert.match(res.body.message, /already exists/);
  });

  test("validates fields", async () => {
    const cases = [
      [{ email: "a@b.co", password: "secret123" }, /Username/],
      [{ username: "bob", email: "nope", password: "secret123" }, /Email/],
      [{ username: "bob", email: "a@b.co", password: "123" }, /at least 6/],
    ];
    for (const [body, pattern] of cases) {
      const res = await h.api().post("/auth/register").send(body);
      assert.equal(res.status, 400);
      assert.match(res.body.message, pattern);
    }
  });

  test("validates profile photo type and size", async () => {
    const bad = await h
      .api()
      .post("/auth/register")
      .send({ username: "bob", email: "b@b.co", password: "secret123", profilePhoto: "javascript:alert(1)" });
    assert.equal(bad.status, 400);

    const big = "data:image/png;base64," + Buffer.alloc(201 * 1024).toString("base64");
    const tooBig = await h
      .api()
      .post("/auth/register")
      .send({ username: "bob", email: "b@b.co", password: "secret123", profilePhoto: big });
    assert.equal(tooBig.status, 413);

    const ok = "data:image/png;base64," + Buffer.alloc(1024).toString("base64");
    const good = await h
      .api()
      .post("/auth/register")
      .send({ username: "bob", email: "b@b.co", password: "secret123", profilePhoto: ok });
    assert.equal(good.status, 201);
    assert.equal(good.body.user.profilePhoto, ok);
  });
});

describe("POST /auth/login", () => {
  test("logs in with correct credentials (email case-insensitive)", async () => {
    const { user } = await h.registerUser({ email: "login@example.com" });
    const res = await h
      .api()
      .post("/auth/login")
      .send({ email: "LOGIN@example.com", password: "secret123" });
    assert.equal(res.status, 200);
    assert.ok(res.body.token);
    assert.equal(res.body.user._id, user._id);
    assert.equal(res.body.user.password, undefined);
  });

  test("wrong password and unknown email give the same 401", async () => {
    await h.registerUser({ email: "login@example.com" });
    const wrong = await h.api().post("/auth/login").send({ email: "login@example.com", password: "nope123" });
    const unknown = await h.api().post("/auth/login").send({ email: "ghost@example.com", password: "nope123" });
    assert.equal(wrong.status, 401);
    assert.equal(unknown.status, 401);
    assert.equal(wrong.body.message, "Invalid email or password");
    assert.equal(unknown.body.message, wrong.body.message);
  });

  test("missing fields give 400", async () => {
    const res = await h.api().post("/auth/login").send({});
    assert.equal(res.status, 400);
  });
});

describe("GET /auth/me and POST /auth/logout", () => {
  test("me returns the current user", async () => {
    const { token, user } = await h.registerUser();
    const res = await h.api().get("/auth/me").set(h.auth(token));
    assert.equal(res.status, 200);
    assert.deepEqual(res.body.user, user);
  });

  test("missing / malformed token gives 401", async () => {
    assert.equal((await h.api().get("/auth/me")).status, 401);
    assert.equal((await h.api().get("/auth/me").set(h.auth("garbage"))).status, 401);
    assert.equal((await h.api().get("/auth/me").set("Authorization", "Token abc")).status, 401);
  });

  test("logout blacklists the token", async () => {
    const { token } = await h.registerUser();
    const out = await h.api().post("/auth/logout").set(h.auth(token));
    assert.equal(out.status, 204);
    const me = await h.api().get("/auth/me").set(h.auth(token));
    assert.equal(me.status, 401);
  });

  test("expired token gives 401", async () => {
    const jwt = require("jsonwebtoken");
    const { user } = await h.registerUser();
    const expired = jwt.sign({ userId: user._id, exp: Math.floor(Date.now() / 1000) - 10 }, "test-secret");
    const res = await h.api().get("/auth/me").set(h.auth(expired));
    assert.equal(res.status, 401);
    assert.match(res.body.message, /expired/);
  });
});

describe("POST /auth/google", () => {
  function mockTokeninfo(payload, ok = true) {
    return mock.method(global, "fetch", async () => ({
      ok,
      status: ok ? 200 : 400,
      json: async () => payload,
    }));
  }

  test("creates a user on first sign-in, logs in afterwards", async (t) => {
    const fetchMock = mockTokeninfo({
      aud: process.env.GOOGLE_CLIENT_ID,
      sub: "g-123",
      email: "G@gmail.com",
      email_verified: "true",
      name: "Gee",
      picture: "https://lh3.googleusercontent.com/x",
    });
    t.after(() => fetchMock.mock.restore());

    const first = await h.api().post("/auth/google").send({ credential: "cred" });
    assert.equal(first.status, 200);
    assert.equal(first.body.created, true);
    assert.equal(first.body.user.email, "g@gmail.com");
    assert.equal(first.body.user.isGoogle, true);
    assert.ok(first.body.token);
    assert.match(fetchMock.mock.calls[0].arguments[0], /id_token=cred$/);

    const second = await h.api().post("/auth/google").send({ credential: "cred" });
    assert.equal(second.status, 200);
    assert.equal(second.body.created, false);
    assert.equal(second.body.user._id, first.body.user._id);
  });

  test("rejects tokens issued for another client id", async (t) => {
    const fetchMock = mockTokeninfo({ aud: "someone-else", email: "x@gmail.com", email_verified: "true" });
    t.after(() => fetchMock.mock.restore());
    const res = await h.api().post("/auth/google").send({ credential: "cred" });
    assert.equal(res.status, 401);
  });

  test("rejects unverified emails and invalid tokens", async (t) => {
    let fetchMock = mockTokeninfo({ aud: process.env.GOOGLE_CLIENT_ID, email: "x@gmail.com", email_verified: "false" });
    assert.equal((await h.api().post("/auth/google").send({ credential: "c" })).status, 401);
    fetchMock.mock.restore();

    fetchMock = mockTokeninfo({ error: "invalid_token" }, false);
    t.after(() => fetchMock.mock.restore());
    assert.equal((await h.api().post("/auth/google").send({ credential: "c" })).status, 401);
  });

  test("requires a credential", async () => {
    const res = await h.api().post("/auth/google").send({});
    assert.equal(res.status, 400);
  });
});

describe("misc", () => {
  test("unknown routes give JSON 404", async () => {
    const res = await h.api().get("/nope");
    assert.equal(res.status, 404);
    assert.equal(res.body.message, "Route not found");
  });

  test("malformed JSON gives 400", async () => {
    const res = await h
      .api()
      .post("/auth/login")
      .set("Content-Type", "application/json")
      .send("{bad json");
    assert.equal(res.status, 400);
  });

  test("health check", async () => {
    const res = await h.api().get("/health");
    assert.equal(res.status, 200);
  });
});
