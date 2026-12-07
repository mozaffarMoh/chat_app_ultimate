/**
 * Runs the API against a throwaway embedded PostgreSQL (data is lost on exit).
 * Handy for local development and the frontend's end-to-end tests:
 *   npm run dev:memory
 */
import { startEmbeddedPostgres } from "./lib/embeddedPostgres.js";

async function main() {
  const pg = await startEmbeddedPostgres();
  process.env.DATABASE_URL = pg.url;
  process.env.JWT_SECRET ||= "dev-memory-secret";
  process.env.ORIGINS ||= "http://localhost:3000";
  console.log(`Embedded PostgreSQL at ${pg.url}`);

  const stop = () => pg.stop().finally(() => process.exit(0));
  process.once("SIGINT", stop);
  process.once("SIGTERM", stop);

  const { startServer } = await import("../src/server.js");
  const server = await startServer();
  // server.ts installs its own SIGINT handler that exits; make sure Postgres stops first.
  process.removeAllListeners("SIGINT");
  process.removeAllListeners("SIGTERM");
  const shutdown = () => server.close(() => void stop());
  process.once("SIGINT", shutdown);
  process.once("SIGTERM", shutdown);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
