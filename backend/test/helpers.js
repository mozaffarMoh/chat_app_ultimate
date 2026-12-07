process.env.NODE_ENV = "test";
process.env.JWT_SECRET = "test-secret";
process.env.GOOGLE_CLIENT_ID = "test-client-id.apps.googleusercontent.com";

const { createServer } = require("http");
const request = require("supertest");
const { io: ioClient } = require("socket.io-client");
const { startEmbeddedPostgres, migrate } = require("../scripts/lib/embeddedPostgres");

let pg;
let httpServer;
let baseUrl;

/**
 * Uses TEST_DATABASE_URL when set (e.g. a Docker Postgres; it is wiped between tests),
 * otherwise starts a throwaway embedded PostgreSQL for this test file.
 */
async function setup() {
  if (process.env.TEST_DATABASE_URL) {
    process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
    migrate(process.env.DATABASE_URL);
  } else {
    pg = await startEmbeddedPostgres();
    process.env.DATABASE_URL = pg.url;
  }
  const { createApp, corsOptions } = require("../src/app");
  const { attachSocket } = require("../src/socket");
  httpServer = createServer(createApp());
  attachSocket(httpServer, corsOptions);
  await new Promise((resolve) => httpServer.listen(0, resolve));
  baseUrl = `http://127.0.0.1:${httpServer.address().port}`;
}

async function teardown() {
  const { closeSocket } = require("../src/socket");
  const { disconnectDb } = require("../src/db");
  await closeSocket();
  await new Promise((resolve) => httpServer.close(resolve));
  await disconnectDb();
  if (pg) await pg.stop();
}

const prisma = () => require("../src/db").db();

async function resetDb() {
  await prisma().$executeRawUnsafe("TRUNCATE users, messages, revoked_tokens, friendships CASCADE");
  registeredSinceReset = [];
}

const api = () => request(baseUrl);

let counter = 0;
let registeredSinceReset = [];

/** Makes every pair of the given users friends (directly in the database). */
async function befriend(...users) {
  const ids = users.map((u) => u.user._id);
  for (let i = 0; i < ids.length; i++) {
    for (let j = i + 1; j < ids.length; j++) {
      const [low, high] = ids[i] < ids[j] ? [ids[i], ids[j]] : [ids[j], ids[i]];
      await prisma().friendship.upsert({
        where: { userLowId_userHighId: { userLowId: low, userHighId: high } },
        create: { requesterId: ids[i], addresseeId: ids[j], userLowId: low, userHighId: high, status: "ACCEPTED" },
        update: { status: "ACCEPTED" },
      });
    }
  }
}

/** Registers a user who is already friends with everyone registered since the last reset. */
async function registerFriend(overrides = {}) {
  const u = await registerUser(overrides);
  await befriend(u, ...registeredSinceReset.filter((other) => other !== u));
  return u;
}

async function registerUser(overrides = {}) {
  counter += 1;
  const body = {
    username: `user${counter}`,
    email: `user${counter}@example.com`,
    password: "secret123",
    ...overrides,
  };
  const res = await api().post("/auth/register").send(body);
  if (res.status !== 201) throw new Error(`register failed: ${res.status} ${JSON.stringify(res.body)}`);
  const registered = { token: res.body.token, user: res.body.user, password: body.password };
  registeredSinceReset.push(registered);
  return registered;
}

const auth = (token) => ({ Authorization: `Bearer ${token}` });

/** Connects a socket and resolves once connected (or rejects with the connect error). */
function connectSocket(token) {
  return new Promise((resolve, reject) => {
    const socket = ioClient(baseUrl, {
      auth: { token },
      transports: ["websocket"],
      reconnection: false,
      forceNew: true,
    });
    socket.once("connect", () => resolve(socket));
    socket.once("connect_error", (err) => {
      socket.close();
      reject(err);
    });
  });
}

function waitFor(socket, event, timeout = 2000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`Timed out waiting for ${event}`)), timeout);
    socket.once(event, (payload) => {
      clearTimeout(timer);
      resolve(payload);
    });
  });
}

/** Records every event a socket receives so tests can assert what was NOT delivered. */
function record(socket) {
  const events = [];
  socket.onAny((event, payload) => events.push({ event, payload }));
  return events;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

module.exports = {
  prisma,
  setup,
  teardown,
  resetDb,
  api,
  registerUser,
  registerFriend,
  befriend,
  auth,
  connectSocket,
  waitFor,
  record,
  sleep,
};
