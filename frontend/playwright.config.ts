import { defineConfig, devices } from "@playwright/test";

/**
 * End-to-end tests run the real backend (from ../backend, against an embedded
 * PostgreSQL) and the Vite dev server, then drive Chrome with fake camera/mic.
 */
const API_PORT = 8099;
const WEB_PORT = 3100;
const BACKEND_DIR = process.env.BACKEND_DIR ?? "../backend";

/**
 * Set E2E_BASE_URL (and E2E_API_URL) to test an already-running deployment instead,
 * e.g. the Docker stack:
 *   E2E_BASE_URL=http://localhost:3000/ChatApp/ E2E_API_URL=http://localhost:8080 npm run e2e
 */
const external = process.env.E2E_BASE_URL;
process.env.E2E_API_URL ??= `http://localhost:${API_PORT}`;

export default defineConfig({
  testDir: "./e2e",
  timeout: 60_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  workers: 1,
  reporter: [["list"]],
  use: {
    baseURL: external ?? `http://localhost:${WEB_PORT}/ChatApp/`,
    channel: "chrome",
    permissions: ["microphone", "camera"],
    launchOptions: {
      args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", "--autoplay-policy=no-user-gesture-required"],
    },
    trace: "retain-on-failure",
  },
  projects: [{ name: "desktop", use: { ...devices["Desktop Chrome"], channel: "chrome" } }],
  webServer: external ? undefined : [
    {
      command: `npm --prefix ${BACKEND_DIR} run dev:memory`,
      url: `http://localhost:${API_PORT}/health`,
      env: { PORT: String(API_PORT), NODE_ENV: "test", ORIGINS: `http://localhost:${WEB_PORT}`, JWT_SECRET: "e2e-secret" },
      reuseExistingServer: false,
      timeout: 120_000,
    },
    {
      command: `npx vite --port ${WEB_PORT} --strictPort`,
      url: `http://localhost:${WEB_PORT}/ChatApp/`,
      env: { VITE_API_URL: `http://localhost:${API_PORT}` },
      reuseExistingServer: false,
    },
  ],
});
