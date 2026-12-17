import { PrismaClient } from "../generated/prisma/client.ts";
import { PrismaPg } from "@prisma/adapter-pg";
import { Pool } from "pg";

const globalForPrisma = globalThis;
const POOL_VERSION = "v3";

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

function isSafeReadSql(queryArg) {
  const sqlText =
    typeof queryArg === "string"
      ? queryArg
      : queryArg && typeof queryArg === "object"
      ? String(queryArg.text || "")
      : "";
  const trimmed = sqlText.trimStart().toUpperCase();
  if (trimmed.startsWith("SELECT ")) return true;
  if (trimmed.startsWith("WITH ") && !/\b(INSERT|UPDATE|DELETE)\b/i.test(trimmed)) {
    return true;
  }
  return false;
}

export function getPgPool() {
  if (globalForPrisma.__pgPool && globalForPrisma.__pgPoolVersion === POOL_VERSION) {
    return globalForPrisma.__pgPool;
  }

  // Jika ada pool versi lama (mis. saat HMR next dev), tutup perlahan agar tidak bocor
  if (globalForPrisma.__pgPool && globalForPrisma.__pgPoolVersion !== POOL_VERSION) {
    const oldPool = globalForPrisma.__pgPool;
    globalForPrisma.__pgPool = null;
    globalForPrisma.__prismaClient = null;
    oldPool.end().catch(() => {});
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
    // Tutup koneksi idle dalam 3 detik sebelum proxy cloud db.prisma.io / NAT memutusnya sepihak (ECONNRESET / P1017)
    idleTimeoutMillis: 3000,
    connectionTimeoutMillis: 30000,
    keepAlive: true,
    keepAliveInitialDelayMillis: 3000,
    allowExitOnIdle: true,
    ssl: {
      rejectUnauthorized: false,
    },
  });

  pool.on("error", (err) => {
    // Mencegah crash jika idle socket diputus oleh serverless proxy / cloud DB
    console.warn("Prisma PG Pool idle connection warning:", err?.message || err);
  });

  // Intercept pool.query SEBELUM @prisma/adapter-pg menerima ECONNRESET
  // sehingga query baca (SELECT) otomatis retry bersih tanpa memunculkan spam prisma:error P1017
  const rawQuery = pool.query.bind(pool);
  pool.query = (...args) => {
    if (typeof args[args.length - 1] === "function" || !isSafeReadSql(args[0])) {
      return rawQuery(...args);
    }

    return (async () => {
      let lastErr;
      for (let attempt = 1; attempt <= 3; attempt++) {
        try {
          return await rawQuery(...args);
        } catch (err) {
          lastErr = err;
          if (!isTransientDbError(err) || attempt === 3) {
            throw err;
          }
          await new Promise((r) => setTimeout(r, 200 * attempt));
        }
      }
      throw lastErr;
    })();
  };

  globalForPrisma.__pgPool = pool;
  globalForPrisma.__pgPoolVersion = POOL_VERSION;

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

  // Safety-net lapis kedua untuk semua operasi baca jika terjadi disconnect di level adapter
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

export const prisma =
  globalForPrisma.__prismaClient && globalForPrisma.__pgPoolVersion === POOL_VERSION
    ? globalForPrisma.__prismaClient
    : createPrismaClient();

globalForPrisma.__prismaClient = prisma;

export default prisma;

