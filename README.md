# ChatApp

Real-time chat with voice messages, voice calls and video calls.

| Part | Stack | Docs |
| --- | --- | --- |
| [`frontend/`](frontend) | React 18, TypeScript, Vite, MUI, TanStack Query, WebRTC | [frontend/README.md](frontend/README.md) |
| [`backend/`](backend) | Node.js 24, TypeScript, Express 5, Socket.IO, Prisma 7 | [backend/README.md](backend/README.md) |
| database | PostgreSQL 18 | [backend/prisma/schema.prisma](backend/prisma/schema.prisma) |

## Run everything with Docker

```bash
cp .env.example .env          # set JWT_SECRET (e.g. `openssl rand -hex 32`)
docker compose up --build -d
```

- Web app: http://localhost:3000/ChatApp/
- API: http://localhost:8080 (health check at `/health`)
- PostgreSQL: `localhost:5433` (user / password / database `chatapp`). It is published on localhost only, so you can use Prisma Studio or the Mongo import against it.

Database migrations run automatically when the backend container starts. Data persists in the `pgdata` volume; `docker compose down -v` deletes it.

Ports and public URLs can be changed in `.env`. For a real domain, set `PUBLIC_API_URL` (baked into the web build) and `WEB_ORIGIN` (allowed by CORS).

### Import the old MongoDB data into the Docker database

```bash
cd backend && npm install
MONGO_URL="mongodb+srv://user:pass@cluster/dbname" \
DATABASE_URL="postgresql://chatapp:chatapp@localhost:5433/chatapp" \
npm run migrate:mongo
```

## Run without Docker

```bash
cd backend && npm install && npm run dev:memory   # API on :8080 with a throwaway embedded PostgreSQL
cd frontend && npm install && npm run dev         # http://localhost:3000/ChatApp/
```

## Tests

```bash
cd backend && npm test        # API + socket + Mongo-import integration tests
cd frontend && npm test       # unit/component tests
cd frontend && npm run e2e    # two real Chrome users against the real backend (needs Chrome)
```
