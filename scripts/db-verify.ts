import nextEnv from "@next/env";
import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";
import { database } from "../lib/db/server";
import { createStore, type StoredTransaction } from "../lib/db/store";
nextEnv.loadEnvConfig(process.cwd());
const sql = database();
const scope = "verification:" + randomUUID();
const otherScope = scope + ":other";
const store = createStore(sql, scope);
const other = createStore(sql, otherScope);
try {
  const generation = await store.generation();
  const assets = [{ asset: "token", symbol: "USDC", name: "USD Coin", type: "Stablecoin", tokenDecimals: 7,
    oraclePriceDecimals: 7, maxLtvBps: 0, liquidationThresholdBps: 0, supported: false }];
  await store.saveAssets(assets);
  assert.deepEqual(await createStore(sql, scope).assets(), assets);
  await other.generation();
  await store.cache("wallet:alice", generation, { balance: 12 }, 60000);
  assert.deepEqual(await store.cached("wallet:alice", generation), { balance: 12 });
  assert.equal(await other.cached("wallet:alice", generation), undefined);
  await store.cache("expired", generation, { balance: 99 }, -1);
  assert.equal(await store.cached("expired", generation), undefined);
  await store.invalidate();
  const nextGeneration = await store.generation();
  assert.notEqual(nextGeneration, generation);
  assert.equal(await store.cached("wallet:alice", nextGeneration), undefined);
  await store.cache("wallet:alice", nextGeneration, { balance: 13 }, 60000);
  await store.cache("wallet:alice", generation, { balance: 12 }, 60000);
  assert.deepEqual(await store.cached("wallet:alice", nextGeneration), { balance: 13 });
  const tx: StoredTransaction = { hash: "a".repeat(64), wallet: "alice", contract: "lending-pool", method: "supply",
    args: { amount: "9007199254740993123" }, status: "pending", created_at: "2026-01-01T00:00:00.000Z" };
  await store.record(tx);
  await store.record({ ...tx, status: "success", confirmed_at: "2026-01-01T00:00:05.000Z" });
  await store.record(tx);
  const history = await store.history("alice");
  assert.equal(history.length, 1);
  assert.equal(history[0].status, "success");
  assert.equal(history[0].args.amount, tx.args.amount);
  assert.deepEqual(await store.history("bob"), []);
  assert.deepEqual(await other.history("alice"), []);
  await store.record({ ...tx, hash: "b".repeat(64), status: "failed" });
  const first = await store.history("alice", 1);
  const second = await store.history("alice", 1, { at: first[0].created_at, hash: first[0].hash });
  assert.equal(first[0].hash, "b".repeat(64));
  assert.equal(second[0].hash, tx.hash);
  // A new repository instance reads the same durable history.
  assert.equal((await createStore(sql, scope).history("alice")).length, 2);
  console.log("PASS: cache TTL, deployment/wallet isolation, invalidation race, idempotent history, status ordering, precision, pagination and persistence.");
} catch (error) {
  console.error("Database verification failed:", error instanceof assert.AssertionError ? error.message : "database connection/query error");
  process.exitCode = 1;
} finally {
  // Remove only records created under this random verification namespace.
  await sql.transaction([
    sql`DELETE FROM alien_transactions WHERE scope IN (${scope}, ${otherScope})`,
    sql`DELETE FROM alien_wallets WHERE scope IN (${scope}, ${otherScope})`,
    sql`DELETE FROM alien_cache WHERE scope IN (${scope}, ${otherScope})`,
    sql`DELETE FROM alien_assets WHERE scope IN (${scope}, ${otherScope})`,
    sql`DELETE FROM alien_scopes WHERE scope IN (${scope}, ${otherScope})`,
  ]).catch(() => { console.error("Could not clean verification records"); process.exitCode = 1; });
}
