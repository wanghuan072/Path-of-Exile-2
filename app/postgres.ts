import pg from "pg";

let pool: pg.Pool | undefined;

export function postgresPool() {
  const connectionString = process.env.DATABASE_URL?.trim();
  if (!connectionString) {
    if (process.env.VERCEL === "1")
      throw Error("Configure Neon DATABASE_URL for this environment.");
    return undefined;
  }
  if (pool) return pool;
  const url = new URL(connectionString);
  if (url.hostname.endsWith(".neon.tech"))
    url.searchParams.set("sslmode", "verify-full");
  return (pool = new pg.Pool({
    connectionString: url.href,
    max: 4,
    connectionTimeoutMillis: 8000,
    idleTimeoutMillis: 5000,
  }));
}
