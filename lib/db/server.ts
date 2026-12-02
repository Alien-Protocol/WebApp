import { neon } from "@neondatabase/serverless";

/** Server routes only: never expose DATABASE_URL to a browser bundle. */
export function database() {
  if (typeof window !== "undefined") throw new Error("Postgres is server-only");
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is required for Postgres storage");
  return neon(url, { fetchOptions: { get signal() { return AbortSignal.timeout(5000); } } });
}
