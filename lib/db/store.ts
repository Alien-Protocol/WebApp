import type { AssetConfig } from "../protocol/types";
import type { NeonQueryFunction } from "@neondatabase/serverless";

export type StoredTransaction = {
  hash: string; wallet: string; contract: string; method: string;
  args: Record<string, unknown>; status: "pending" | "success" | "failed";
  created_at: string; confirmed_at?: string | null;
};

export function createStore(sql: NeonQueryFunction<false, false>, scope: string) {
  return {
    async generation() {
      const rows = await sql`SELECT generation FROM alien_scopes WHERE scope = ${scope}`;
      if (rows.length) return String(rows[0].generation);
      await sql`INSERT INTO alien_scopes (scope) VALUES (${scope}) ON CONFLICT (scope) DO NOTHING`;
      const initialized = await sql`SELECT generation FROM alien_scopes WHERE scope = ${scope}`;
      return String(initialized[0].generation);
    },
    async cached<T>(key: string, generation: string): Promise<T | undefined> {
      const rows = await sql`SELECT value FROM alien_cache c JOIN alien_scopes s USING (scope)
        WHERE c.scope = ${scope} AND c.key = ${key} AND c.generation = ${generation}::bigint
        AND c.generation = s.generation AND c.expires_at > now()`;
      return rows[0]?.value as T | undefined;
    },
    async cache(key: string, generation: string, value: unknown, ttlMs: number) {
      await sql`INSERT INTO alien_cache (scope, key, generation, value, expires_at)
        SELECT scope, ${key}, generation, ${JSON.stringify(value)}::jsonb, now() + ${ttlMs} * interval '1 millisecond'
        FROM alien_scopes WHERE scope = ${scope} AND generation = ${generation}::bigint
        ON CONFLICT (scope, key) DO UPDATE SET generation = EXCLUDED.generation,
          value = EXCLUDED.value, expires_at = EXCLUDED.expires_at
        WHERE alien_cache.generation <= EXCLUDED.generation`;
    },
    async saveAssets(assets: AssetConfig[]) {
      await sql`INSERT INTO alien_assets (scope, assets) VALUES (${scope}, ${JSON.stringify(assets)}::jsonb)
        ON CONFLICT (scope) DO UPDATE SET assets = EXCLUDED.assets, updated_at = now()`;
    },
    async assets(): Promise<AssetConfig[]> {
      const rows = await sql`SELECT assets FROM alien_assets WHERE scope = ${scope}`;
      return rows[0]?.assets ?? [];
    },
    async invalidate() {
      await sql`INSERT INTO alien_scopes (scope, generation) VALUES (${scope}, 1)
        ON CONFLICT (scope) DO UPDATE SET generation = alien_scopes.generation + 1`;
    },
    async touchWallet(address: string) {
      await sql`INSERT INTO alien_wallets (scope, address) VALUES (${scope}, ${address})
        ON CONFLICT (scope, address) DO UPDATE SET last_seen_at = now()
        WHERE alien_wallets.last_seen_at < now() - interval '1 minute'`;
    },
    async record(tx: StoredTransaction) {
      await sql.transaction([
        sql`INSERT INTO alien_wallets (scope, address) VALUES (${scope}, ${tx.wallet})
          ON CONFLICT (scope, address) DO UPDATE SET last_seen_at = now()`,
        sql`INSERT INTO alien_transactions (scope, hash, wallet, contract, method, args, status, created_at, confirmed_at)
          VALUES (${scope}, ${tx.hash}, ${tx.wallet}, ${tx.contract}, ${tx.method}, ${JSON.stringify(tx.args)}::jsonb,
            ${tx.status}, ${tx.created_at}::timestamptz, ${tx.confirmed_at ?? null}::timestamptz)
          ON CONFLICT (scope, hash) DO UPDATE SET status = EXCLUDED.status, confirmed_at = EXCLUDED.confirmed_at, checked_at = now()
          WHERE alien_transactions.status = 'pending'`,
      ]);
    },
    async history(wallet: string, limit = 100, before?: { at: string; hash: string }): Promise<StoredTransaction[]> {
      return await sql`SELECT hash, wallet, contract, method, args, status, created_at, confirmed_at
        FROM alien_transactions WHERE scope = ${scope} AND wallet = ${wallet}
        AND (${before?.at ?? null}::timestamptz IS NULL OR (created_at, hash) < (${before?.at ?? null}::timestamptz, ${before?.hash ?? ""}))
        ORDER BY created_at DESC, hash DESC LIMIT ${limit}` as StoredTransaction[];
    },
    async pending(wallet: string): Promise<StoredTransaction[]> {
      return await sql`SELECT hash, wallet, contract, method, args, status, created_at FROM alien_transactions
        WHERE scope = ${scope} AND wallet = ${wallet} AND status = 'pending'
        AND checked_at < now() - interval '10 seconds' ORDER BY checked_at LIMIT 5` as StoredTransaction[];
    },
    async checked(hash: string) {
      await sql`UPDATE alien_transactions SET checked_at = now() WHERE scope = ${scope} AND hash = ${hash}`;
    },
    async cleanup() {
      await sql`DELETE FROM alien_cache WHERE (scope, key) IN
        (SELECT scope, key FROM alien_cache WHERE expires_at < now() ORDER BY expires_at LIMIT 500)`;
    },
  };
}
