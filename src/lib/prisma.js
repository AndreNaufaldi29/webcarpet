import { PrismaClient } from "../generated/prisma/client.ts";
import { PrismaPg } from "@prisma/adapter-pg";
import { Pool } from "pg";

const globalForPrisma = globalThis;

const READ_ONLY_OPS = new Set([
  "findUnique",
  "findUniqueOrThrow",
  "findFirst",
  "findFirstOrThrow",
  "findMany",
  "count",
  "aggregate",
  "groupBy",
]);

export function isTransientDbError(err) {
  if (!err) return false;
  const code = err.code || err?.cause?.code || "";
  if (
    code === "P1017" ||
    code === "P1001" ||
    code === "P1002" ||
    code === "P2024" ||
    code === "57P01" ||
    code === "57P02" ||
    code === "57P03" ||
    code === "08006" ||
    code === "08003" ||
    code === "ECONNRESET" ||
    code === "ETIMEDOUT" ||
    code === "EPIPE"
  ) {
    return true;
  }
  const msg = String(err.message || "");
  return /Server has closed the connection|Connection terminated|timeout exceeded|ECONNRESET|ETIMEDOUT|EPIPE|socket hang up|Client has encountered a connection error/i.test(
    msg
  );
}

export function getPgPool() {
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
    max: 5,
    // Tutup koneksi idle lebih cepat (5 detik) sebelum proxy cloud db.prisma.io memutusnya sepihak (P1017)
    idleTimeoutMillis: 5000,
    connectionTimeoutMillis: 30000,
    keepAlive: true,
    keepAliveInitialDelayMillis: 5000,
    allowExitOnIdle: true,
    ssl: {
      rejectUnauthorized: false,
    },
  });

  pool.on("error", (err) => {
    // Mencegah crash jika idle socket diputus oleh serverless proxy / cloud DB
    console.warn("Prisma PG Pool idle connection warning:", err?.message || err);
  });

  globalForPrisma.__pgPool = pool;

  return pool;
}

/**
 * Eksekusi raw SQL read query langsung melalui pg.Pool dengan retry otomatis
 * bila proxy cloud DB menutup koneksi idle (P1017 / ECONNRESET / timeout).
 */
export async function queryPgWithRetry(text, params = [], maxAttempts = 3) {
  const pool = getPgPool();
  let lastErr;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await pool.query(text, params);
    } catch (err) {
      lastErr = err;
      if (!isTransientDbError(err) || attempt === maxAttempts) {
        throw err;
      }
      await new Promise((r) => setTimeout(r, 250 * attempt));
    }
  }
  throw lastErr;
}

function createPrismaClient() {
  const pool = getPgPool();
  const adapter = new PrismaPg(pool);

  const baseClient = new PrismaClient({
    adapter,
    log: process.env.NODE_ENV === "development" ? ["warn", "error"] : ["error"],
  });

  // Auto-retry aman untuk semua operasi baca (read-only) jika terkena P1017 / disconnect proxy cloud
  return baseClient.$extends({
    query: {
      $allModels: {
        async $allOperations({ operation, args, query }) {
          if (!READ_ONLY_OPS.has(operation)) {
            return query(args);
          }

          let lastErr;
          for (let attempt = 1; attempt <= 3; attempt++) {
            try {
              return await query(args);
            } catch (err) {
              lastErr = err;
              if (!isTransientDbError(err) || attempt === 3) {
                throw err;
              }
              await new Promise((r) => setTimeout(r, 250 * attempt));
            }
          }
          throw lastErr;
        },
      },
    },
  });
}

export const prisma = globalForPrisma.__prismaClient || createPrismaClient();

globalForPrisma.__prismaClient = prisma;

export default prisma;

