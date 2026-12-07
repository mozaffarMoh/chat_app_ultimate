import express from "express";
import cors, { type CorsOptions } from "cors";
import helmet from "helmet";
import { config } from "./config.js";
import { db } from "./db.js";
import { errorHandler, notFound } from "./middleware/errorHandler.js";
import { authRouter } from "./routes/auth.js";
import { conversationsRouter } from "./routes/conversations.js";
import { friendsRouter } from "./routes/friends.js";
import { messagesRouter } from "./routes/messages.js";
import { usersRouter } from "./routes/users.js";

export const corsOptions: CorsOptions = {
  origin(origin, callback) {
    // Requests without an Origin header (curl, mobile apps, same-origin) are allowed.
    if (!origin || config.origins.includes(origin)) return callback(null, true);
    return callback(new Error("Not allowed by CORS"));
  },
  methods: ["GET", "POST", "PUT", "PATCH", "DELETE"],
  credentials: true,
};

export function createApp() {
  const app = express();

  app.disable("x-powered-by");
  app.set("trust proxy", 1);
  app.use(helmet());
  app.use(cors(corsOptions));
  // Voice messages are sent as base64 data URLs, hence the generous limit.
  app.use(express.json({ limit: "12mb" }));

  app.get("/health", async (_req, res) => {
    try {
      await db().$queryRaw`SELECT 1`;
      res.json({ status: "ok", database: "ok" });
    } catch {
      res.status(503).json({ status: "error", database: "unreachable" });
    }
  });
  app.use("/auth", authRouter);
  app.use("/users", usersRouter);
  app.use("/conversations", conversationsRouter);
  app.use("/friends", friendsRouter);
  app.use("/messages", messagesRouter);

  app.use(notFound);
  app.use(errorHandler);
  return app;
}
