import { createServer } from "node:http";
import { config } from "./config.js";
import { createApp, corsOptions } from "./app.js";
import { db, disconnectDb } from "./db.js";
import { attachSocket, closeSocket } from "./socket.js";

export async function startServer() {
  await db().$connect();
  console.log("Connected to PostgreSQL");

  const httpServer = createServer(createApp());
  attachSocket(httpServer, corsOptions);
  await new Promise<void>((resolve) => httpServer.listen(config.port, resolve));
  console.log(`Server listening on port ${config.port}`);

  let stopping = false;
  const shutdown = async () => {
    if (stopping) return;
    stopping = true;
    await closeSocket();
    httpServer.close();
    await disconnectDb();
    process.exit(0);
  };
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
  return httpServer;
}

if (require.main === module) {
  startServer().catch((err) => {
    console.error("Failed to start server:", err);
    process.exit(1);
  });
}
