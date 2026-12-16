import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { Pool } from "pg";
import { PrismaClient } from "../generated/prisma/client.js";

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  throw new Error("DATABASE_URL environment variable is not set");
}

const globalForPrisma = globalThis as unknown as {
  prisma?: PrismaClient;
  pgPool?: Pool;
};

const pool =
  globalForPrisma.pgPool ??
  new Pool({
    connectionString,
    max: process.env.VERCEL ? 5 : 10,
  });

const adapter = new PrismaPg(pool);

export const pgPool = pool;
export const prisma = globalForPrisma.prisma ?? new PrismaClient({ adapter });

globalForPrisma.pgPool = pgPool;
globalForPrisma.prisma = prisma;
