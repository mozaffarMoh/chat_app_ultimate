import type { ErrorRequestHandler, RequestHandler } from "express";
import { config } from "../config.js";
import { Prisma } from "../generated/prisma/client.js";

export const notFound: RequestHandler = (_req, res) => {
  res.status(404).json({ message: "Route not found" });
};

export const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  let status: number = err.status ?? err.statusCode ?? 500;
  let message: string = err.message || "Internal server error";

  if (err.type === "entity.too.large") {
    status = 413;
    message = "Request is too large";
  } else if (err.type === "entity.parse.failed") {
    status = 400;
    message = "Malformed JSON body";
  } else if (err instanceof Prisma.PrismaClientKnownRequestError) {
    // P2002 unique violation (e.g. a racing duplicate sign-up), P2025 record not found
    if (err.code === "P2002") [status, message] = [409, "Already exists"];
    else if (err.code === "P2025") [status, message] = [404, "Not found"];
  } else if (err.message === "Not allowed by CORS") {
    status = 403;
  }

  if (status >= 500) {
    if (!config.isTest) console.error(err);
    message = "Internal server error";
  }

  res.status(status).json({ message });
};
