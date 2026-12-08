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

## Deploy to Render

[`render.yaml`](render.yaml) deploys both apps: `chatapp-api` (Docker, from `backend/`) and `chatapp-web` (static site, from `frontend/`). The database is not included because Render's free PostgreSQL is deleted after 30 days; use a free [Neon](https://neon.tech) database instead.

1. **Database:** create a Neon project and copy its connection string (`postgresql://...?sslmode=require`).
2. **Render:** Dashboard → **New → Blueprint** → select this repository. Render asks for the values marked `sync: false`:
   - `DATABASE_URL`: the Neon connection string
   - `ORIGINS`: the web app URL, e.g. `https://chatapp-web.onrender.com`
   - `VITE_API_URL`: the API URL, e.g. `https://chatapp-api.onrender.com`
   - `GOOGLE_CLIENT_ID` / `VITE_GOOGLE_CLIENT_ID`: your Google OAuth client ID (leave empty to hide Google sign-in)

   `JWT_SECRET` is generated automatically. Migrations run when the API starts.
3. **Check the URLs:** if Render added a suffix to a service URL (because the name was taken), update `ORIGINS` on the API and `VITE_API_URL` on the web app, then redeploy the web app (the API URL is baked into its build).
4. **Google sign-in:** add the web app URL to *Authorized JavaScript origins* in Google Cloud Console.

Every push to `main` redeploys the app whose folder changed. On the free plan the API sleeps after 15 minutes without traffic; the first request afterwards takes about 30 seconds.

## Tests

```bash
cd backend && npm test        # API + socket + Mongo-import integration tests
cd frontend && npm test       # unit/component tests
cd frontend && npm run e2e    # two real Chrome users against the real backend (needs Chrome)
```
