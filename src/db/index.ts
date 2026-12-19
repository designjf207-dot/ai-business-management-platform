import { drizzle as drizzlePg, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { drizzle as drizzleProxy } from "drizzle-orm/pg-proxy";
import { Pool } from "pg";

const databaseUrl =
  process.env.DATABASE_URL ||
  process.env.POSTGRES_URL ||
  process.env.POSTGRES_PRISMA_URL;

const supabaseUrl = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseSecretKey = process.env.SUPABASE_SECRET_KEY;

const isLocalDb =
  !databaseUrl ||
  databaseUrl.includes("127.0.0.1") ||
  databaseUrl.includes("localhost");

const globalForDb = globalThis as typeof globalThis & {
  __arenaNextJsPostgresqlPool?: Pool;
};

export const pool = databaseUrl
  ? (globalForDb.__arenaNextJsPostgresqlPool ??
    new Pool({
      connectionString: databaseUrl,
      max: 5,
      ssl: isLocalDb ? undefined : { rejectUnauthorized: false },
    }))
  : null;

if (pool && process.env.NODE_ENV !== "production") {
  globalForDb.__arenaNextJsPostgresqlPool = pool;
}

function createProxyDb(): NodePgDatabase {
  const endpoint = supabaseUrl
    ? `${supabaseUrl.replace(/\/$/, "")}/functions/v1/mudir-db`
    : "";

  const proxy = drizzleProxy(async (query, params, method) => {
    if (!endpoint || !supabaseSecretKey) {
      throw new Error(
        "Database is not configured. Set DATABASE_URL or SUPABASE_URL + SUPABASE_SECRET_KEY.",
      );
    }

    const res = await fetch(endpoint, {
      method: "POST",
      cache: "no-store",
      headers: {
        "Content-Type": "application/json",
        apikey: supabaseSecretKey,
      },
      body: JSON.stringify({ sql: query, params, method }),
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      throw new Error(`Supabase DB proxy error (${res.status}): ${errText}`);
    }

    const data = (await res.json()) as { rows?: unknown[][] };
    return { rows: data.rows ?? [] };
  });

  return proxy as unknown as NodePgDatabase;
}

export const db: NodePgDatabase = pool ? drizzlePg(pool) : createProxyDb();
