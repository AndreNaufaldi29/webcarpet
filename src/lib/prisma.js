import { PrismaClient } from "../generated/prisma/client.ts";
import { PrismaPg } from "@prisma/adapter-pg";
import { Pool } from "pg";

const globalForPrisma = globalThis;

function getPgPool() {
  if (globalForPrisma.__pgPool) {
    return globalForPrisma.__pgPool;
  }

  let connectionString =
    process.env.DATABASE_URL ||
    process.env.DATABASE_POSTGRES_URL ||
    "postgresql://postgres:123@localhost:5432/abcarpet?schema=public";

  // Normalisasi sslmode agar tidak memicu Security Warning di log Vercel / node-postgres
  if (connectionString.includes("sslmode=require")) {
    connectionString = connectionString.replace("sslmode=require", "sslmode=verify-full");
  }

  const pool = new Pool({
    connectionString,
    max: 10,
    idleTimeoutMillis: 20000,
    connectionTimeoutMillis: 10000,
    keepAlive: true,
    keepAliveInitialDelayMillis: 10000,
    ssl: {
      rejectUnauthorized: false,
    },
  });

  pool.on("error", (err) => {
    // Mencegah crash jika idle socket diputus oleh serverless proxy / cloud DB
    console.warn("Prisma PG Pool idle connection warning:", err?.message || err);
  });

  if (process.env.NODE_ENV !== "production") {
    globalForPrisma.__pgPool = pool;
  }

  return pool;
}

function createPrismaClient() {
  const pool = getPgPool();
  const adapter = new PrismaPg(pool);

  return new PrismaClient({
    adapter,
    log: process.env.NODE_ENV === "development" ? ["warn", "error"] : ["error"],
  });
}

export const prisma = globalForPrisma.__prismaClient || createPrismaClient();

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.__prismaClient = prisma;
}

export default prisma;

