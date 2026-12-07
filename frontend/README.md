# ChatApp — frontend

Real-time chat with voice messages, voice calls and video calls.
React 18 + TypeScript + Vite + MUI, TanStack Query for server state, Socket.IO for live events, and native WebRTC for calls.

Live: https://mozaffarmoh.github.io/ChatApp

## Getting started

```bash
npm install
cp .env.example .env    # point VITE_API_URL at your backend
npm run dev             # http://localhost:3000/ChatApp/
```

To run against a throwaway local backend (embedded PostgreSQL, no database setup):

```bash
cd ../backend && npm install && npm run dev:memory   # API on :8080, throwaway PostgreSQL
```

## Environment

| Variable | Default | Purpose |
| --- | --- | --- |
| `VITE_API_URL` | `https://chatappapi-2w5v.onrender.com` | Backend REST + Socket.IO URL |
| `VITE_GOOGLE_CLIENT_ID` | project client id | Google sign-in (must match backend `GOOGLE_CLIENT_ID`) |

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Dev server |
| `npm run build` | Type-check + production build (PWA included) |
| `npm run lint` | ESLint |
| `npm test` | Unit/component tests (Vitest + Testing Library) |
| `npm run e2e` | End-to-end tests (Playwright + Chrome). Starts `../backend` with an embedded PostgreSQL and drives two real users through messaging, voice messages and calls using fake camera/mic. Requires Google Chrome and the backend's dependencies installed. |
| `npm run deploy` | Build and publish to GitHub Pages |

To run the whole stack (PostgreSQL + API + this app) in Docker, see the root README.

## Project layout

```
src/
  api/          axios client (auth header, 401 handling) + typed endpoints
  auth/         AuthContext (session), route guards, token storage
  socket/       one Socket.IO connection per session; presence + cache updates
  calls/        CallContext (call state machine), WebRTC helpers, call overlay
  i18n/         i18next setup, en/ar strings, locale-aware date formatter
  preferences/  theme mode, accent color and language (saved in localStorage), settings dialog
  hooks/        React Query hooks (users, conversations) and cache helpers
  components/   UI: sidebar/, chat/, dialogs, avatar, etc.
  pages/        Welcome, Login, Register, Chat
  utils/        formatting, image resizing, sounds
e2e/            Playwright specs
```

## Languages and themes

- UI languages: English and Arabic (right-to-left). Strings live in `src/i18n/locales/`; `en.ts` defines the keys and
  TypeScript fails the build if `ar.ts` is missing one. To add a string, add it to both files and use
  `const { t } = useTranslation(); t("section.key")`. Outside React, import `i18n` from `src/i18n` and call `i18n.t(...)`.
- RTL is handled by MUI (`theme.direction`) plus an Emotion cache with `stylis-plugin-rtl`, so `ml`/`pr`/`left` etc. are
  mirrored automatically. Add `className="flip-rtl"` to icons that point in a direction (arrows, send).
- Themes: System / Light / Dark, plus five accent colors (`ACCENTS` in `src/theme.ts`). App-specific colors are in
  `theme.palette.chat` (use them in `sx` as `bgcolor: "chat.surface"`); avoid hard-coded colors so every theme works.
- Times use the 12-hour clock in both languages (`date.time` pattern in the locale files).
