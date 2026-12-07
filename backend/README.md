# ChatApp API

REST + Socket.IO backend for ChatApp: accounts (email/password and Google), messaging with read receipts, voice messages, presence, and WebRTC call signalling.

**Stack:** Node.js 24 · TypeScript · Express 5 · Socket.IO · PostgreSQL 18 · Prisma 7

## Getting started

### Option 1: no database setup (embedded PostgreSQL, data is thrown away on exit)

```bash
npm install
npm run dev:memory        # http://localhost:8080
```

### Option 2: your own PostgreSQL

```bash
npm install
cp .env.example .env      # set DATABASE_URL and JWT_SECRET
npm run db:deploy         # create the tables
npm run dev               # http://localhost:8080 (auto-reload)
```

### Option 3: Docker (whole stack)

From the repository root: `docker compose up --build`. See the root README.

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Start with auto-reload (`tsx watch`) |
| `npm run dev:memory` | Start against a throwaway embedded PostgreSQL |
| `npm run build` | Generate the Prisma client and compile to `dist/` |
| `npm start` | Apply migrations, then run `dist/server.js` (production) |
| `npm test` | Integration tests (each test file gets its own embedded PostgreSQL; set `TEST_DATABASE_URL` to use an existing one, which is wiped) |
| `npm run typecheck` | Type-check the app and scripts |
| `npm run db:migrate` | Create a new migration after editing `prisma/schema.prisma` (dev) |
| `npm run db:deploy` | Apply pending migrations |
| `npm run db:studio` | Browse the data in Prisma Studio |
| `npm run migrate:mongo` | One-off import of the old MongoDB data (see below) |

## Environment variables

| Variable | Required | Default | Purpose |
| --- | --- | --- | --- |
| `DATABASE_URL` | yes | – | PostgreSQL connection string |
| `JWT_SECRET` | yes | – | Secret used to sign login tokens (use a long random string) |
| `JWT_EXPIRES_IN` | no | `7d` | Login lifetime |
| `PORT` | no | `8080` | HTTP port |
| `ORIGINS` | no | – | Comma-separated allowed browser origins (CORS) |
| `GOOGLE_CLIENT_ID` | for Google sign-in | – | Must match the frontend's client id |

## Database

Schema: [`prisma/schema.prisma`](prisma/schema.prisma). Migrations are in `prisma/migrations/`.

- `users`: unique email, bcrypt password hash (empty for Google-only accounts).
- `messages`: foreign keys to `users` with `ON DELETE CASCADE`, so deleting an account removes its conversations. Indexed for conversation paging (`sender, receiver, created_at, id`) and unread counts. `reply_to_id` points at another message (`ON DELETE SET NULL`).
- `friendships`: a pending request or an accepted friendship; `(user_low_id, user_high_id)` is unique so a pair has one row whoever asked. The migration (and `migrate:mongo`) befriends everyone who had already exchanged messages.
- `message_reactions`: primary key `(message_id, user_id)` (one reaction per user per message), cascades with the message and the user.
- `revoked_tokens`: logged-out JWTs, stored as SHA-256 hashes; expired rows are pruned automatically.

IDs are strings: new rows use time-ordered UUIDv7, and rows imported from MongoDB keep their original ObjectId.

### Moving the existing data from MongoDB

```bash
# 1. Create the tables in the new database
DATABASE_URL="postgresql://..." npm run db:deploy
# 2. Copy users and messages
MONGO_URL="mongodb+srv://user:pass@cluster/dbname" DATABASE_URL="postgresql://..." npm run migrate:mongo
```

- IDs, password hashes and timestamps are preserved, so everyone can log in with their existing password and links keep working.
- Emails are lower-cased. If two accounts shared an email, only the first is kept.
- Messages from deleted accounts are skipped. Messages from before v2 are marked as read.
- It is safe to re-run: existing rows are skipped.
- Use the database name in `MONGO_URL` (Mongoose's default database is `test`).

## Project layout

```
prisma/
  schema.prisma          data model
  migrations/            SQL migrations
src/
  server.ts              entry point (DB connect, HTTP + Socket.IO)
  app.ts                 Express app (createApp(), used by tests)
  db.ts                  Prisma client (pg driver adapter)
  socket.ts              Socket.IO auth, presence, call signalling, emit helpers
  config.ts              environment
  middleware/            auth (Bearer JWT), error handler
  routes/                auth, users, conversations, messages
  utils/                 validation, tokens, serializers, errors
  generated/prisma/      generated Prisma client (git-ignored)
scripts/
  dev-memory.ts          run with embedded PostgreSQL
  migrate-from-mongo.ts  one-off MongoDB -> PostgreSQL import
test/                    node:test + supertest + socket.io-client integration tests
```

## API

All endpoints take and return JSON. Errors are `{ "message": string }` with a matching status code. Authenticated endpoints need `Authorization: Bearer <token>`.

| Method | Path | Description |
| --- | --- | --- |
| POST | `/auth/register` | `{username, email, password, profilePhoto?}` → `{token, user}` |
| POST | `/auth/login` | `{email, password}` → `{token, user}` |
| POST | `/auth/google` | `{credential}` → `{token, user, created}` |
| POST | `/auth/logout` | Revokes the current token |
| GET | `/auth/me` | Current user |
| GET | `/users?page&limit&search` | My **friends** with `unreadCount` and `lastMessageAt`, recent conversations first |
| GET | `/users/search?q` | Find people to add: username prefix (2+ chars) or exact email. Returns `{_id, username, profilePhoto, relationship, requestId}` — never emails |
| GET | `/users/:id` | Me or a friend (403 otherwise) |
| GET | `/friends/requests` | `{incoming, outgoing}` pending requests |
| POST | `/friends/requests` | `{userId}` — send; accepts instead if they already asked me |
| POST | `/friends/requests/:id/accept` | Receiver only |
| DELETE | `/friends/requests/:id` | Decline (receiver) or cancel (sender) |
| DELETE | `/friends/:userId` | Unfriend (messages are kept, hidden until friends again) |
| PATCH | `/users/me` | `{username?, profilePhoto?, currentPassword?, newPassword?}` |
| DELETE | `/users/me` | Deletes the account and its messages |
| GET | `/conversations/:userId/messages?before&limit` | Page of messages (oldest first); marks incoming as read |
| POST | `/conversations/:userId/messages` | `{text}` or `{audio, duration}`, plus optional `replyTo` (a message id from the same conversation) |
| PATCH | `/messages/:id` | `{text}` — sender only, text messages only |
| DELETE | `/messages/:id` | Sender only; replies to it keep existing with `replyTo: null` |
| PUT | `/messages/:id/reaction` | `{emoji}` — either participant; one reaction per user, replaces the previous one |
| DELETE | `/messages/:id/reaction` | Removes my reaction |

### Socket.IO

Connect with `io(API_URL, { auth: { token } })`.

- Server → client: `presence:list`, `presence:update`, `message:new`, `message:updated`, `message:deleted`, `message:reactions`, `messages:read`, `friends:request`, `friends:accepted`, `friends:request-removed`, `friends:removed`, `call:incoming`, `call:accepted`, `call:ended`
- Client → server: `call:start {to, type, signal}`, `call:answer {to, signal}`, `call:end {to}`

Events are delivered only to the users involved (each user has a private room). Presence is shared with friends only, and calls are only relayed between friends (to anyone else the callee looks unavailable).
