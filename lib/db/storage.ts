import { createHash } from "node:crypto";
import { database } from "./server";
import { createStore } from "./store";
import type { Deployment } from "../stellar/server/routes";

export const STORAGE_WARNING = "Transaction history storage is unavailable. Live balances can still update; check Stellar Expert for transactions.";
export function storageScope(d: Deployment) {
  return createHash("sha256").update(JSON.stringify({ network: d.networkPassphrase,
    contracts: d.contracts.map(c => [c.name, c.contractId]), collateral: d.collateralIds })).digest("hex");
}
export function storage(d: Deployment) {
  try { return process.env.DATABASE_URL ? createStore(database(), storageScope(d)) : null; }
  catch { storageFailure(); return null; }
}
let lastWarning = 0;
export function storageFailure() {
  if (Date.now() - lastWarning > 60_000) {
    console.warn("[storage] PostgreSQL unavailable; verify connection and run db:migrate.");
    lastWarning = Date.now();
  }
}
let lastCleanup = 0;
const inflight = new Map<string, Promise<unknown>>();
/** Expired values are never served as current chain state. Single-flight per server process. */
export async function cached<T>(d: Deployment, key: string, ttl: number, load: () => Promise<T>): Promise<T> {
  const db = storage(d);
  if (!db) return load();
  let generation: string | undefined;
  try {
    if (db) {
      generation = await db.generation();
      const value = await db.cached<T>(key, generation);
      if (value !== undefined) return value;
    }
  } catch { storageFailure(); }
  const flightKey = storageScope(d) + ":" + (generation ?? "offline") + ":" + key;
  const existing = inflight.get(flightKey);
  if (existing) return existing as Promise<T>;
  const pending = (async () => {
    const value = await load();
    if (db && generation !== undefined) {
      try {
        await db.cache(key, generation, value, ttl);
        if (Date.now() - lastCleanup > 60_000) { lastCleanup = Date.now(); await db.cleanup(); }
      } catch { storageFailure(); }
    }
    return value;
  })();
  inflight.set(flightKey, pending);
  try { return await pending; } finally { if (inflight.get(flightKey) === pending) inflight.delete(flightKey); }
}
