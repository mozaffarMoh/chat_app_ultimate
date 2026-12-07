import type { User } from "../generated/prisma/client.js";

export type PublicUserRow = Pick<User, "id" | "username" | "email" | "profilePhoto" | "isGoogle">;
