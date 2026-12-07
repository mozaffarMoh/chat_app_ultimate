import "dotenv/config";

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing required environment variable: ${name}`);
  return value;
}

const env = process.env;

export const config = {
  env: env.NODE_ENV ?? "development",
  isTest: env.NODE_ENV === "test",
  port: Number(env.PORT) || 8080,
  jwtSecret: required("JWT_SECRET"),
  jwtExpiresIn: (env.JWT_EXPIRES_IN || "7d") as `${number}${"s" | "m" | "h" | "d"}` | number,
  origins: (env.ORIGINS ?? "")
    .split(",")
    .map((o) => o.trim())
    .filter(Boolean),
  googleClientId: env.GOOGLE_CLIENT_ID ?? "",
} as const;
