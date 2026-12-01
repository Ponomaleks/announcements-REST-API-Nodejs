import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../generated/prisma/client.ts";
import { getDatabaseUrl } from "../prisma/database-url.ts";

const connectionString = getDatabaseUrl();

if (!connectionString) {
    throw new Error("Missing DATABASE_URL");
}

const adapter = new PrismaPg({
    connectionString
});

export const prisma = new PrismaClient({
    adapter
});