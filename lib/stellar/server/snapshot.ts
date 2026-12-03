import { Account, Address, Contract, TransactionBuilder, rpc, scValToNative } from "@stellar/stellar-sdk";
import { emptySnapshot, type AssetConfig, type ProtocolSnapshot } from "../../protocol/types";
import { BPS_DENOM, QUOTE_SCALE } from "../../protocol/constants";
import type { Deployment } from "./routes";
import { cached as persistedCache, storage, storageFailure } from "../../db/storage";
import { ApiError } from "./wire";

const pool = "lending-pool";
const vault = "collateral-vault";
const oracle = "oracle-adapter";
type RawPosition = { user: string; collateral: { asset: string; amount: string }[] };
type RawConfig = { token_decimals: number; oracle_price_decimals: number; max_ltv_bps: number; liquidation_threshold_bps: number };
type RawDebt = { principal: string; accrued_interest: string; interest_rate_bps: number; last_accrual_at: string };
type RawPrice = { price: string; timestamp: string; write_timestamp: string };

function logReadFailure(contract: string, method: string, error: unknown, asset?: string) {
  if (error instanceof Error && /Error\(Contract, #13\)/.test(error.message)) return null;
  console.error("[stellar] Contract read failed", {
    contract, method, ...(asset ? { asset } : {}),
    error: error instanceof Error ? error.message : "Unknown contract error",
  });
  return null;
}

async function tokenRead<T>(deployment: Deployment, asset: string, method: string, user?: string): Promise<T> {
  const args = user ? [Address.fromString(user).toScVal()] : [];
  const source = new Account(Address.account(new Uint8Array(32)).toString(), "0");
  const tx = new TransactionBuilder(source, { fee: "100", networkPassphrase: deployment.networkPassphrase })
    .addOperation(new Contract(asset).call(method, ...args)).setTimeout(30).build();
  const sim = await deployment.connection.simulateTransaction(tx);
  if (!rpc.Api.isSimulationSuccess(sim) || !sim.result) throw new ApiError(502, "Could not read token " + method + " for " + asset);
  return scValToNative(sim.result.retval) as T;
}

// SEP-41 token metadata changes much less frequently than balances or prices.
type TokenMetadata = { expires: number; data: Promise<[string, string, number]> };
const tokenInfo = new WeakMap<Deployment, Map<string, TokenMetadata>>();
function metadata(d: Deployment, asset: string) {
  const cache = tokenInfo.get(d) ?? new Map<string, TokenMetadata>();
  tokenInfo.set(d, cache);
  const entry = cache.get(asset);
  if (entry && entry.expires > Date.now()) return entry.data;
  const data = persistedCache(d, "metadata:" + asset, 300_000, () => Promise.all([tokenRead<string>(d, asset, "symbol"), tokenRead<string>(d, asset, "name"), tokenRead<number>(d, asset, "decimals")]));
  cache.set(asset, { data, expires: Date.now() + 300_000 });
  void data.catch(() => cache.delete(asset));
  return data;
}

async function publicState(d: Deployment) {
  const state = emptySnapshot();
  const pauses = Promise.all(Object.entries(state.pause).flatMap(([module, flags]) => Object.keys(flags).map(async key => {
    const operation = { tag: key[0].toUpperCase() + key.slice(1) };
    (flags as Record<string, boolean>)[key] = await d.read(module === "pool" ? pool : vault, "is_operation_paused", { operation });
  })));
  const [borrowAsset, positions, supply, borrowed, liquidity, utilization, rate, threshold, supportedIds] = await Promise.all([
    d.read<string | null>(pool, "get_borrow_asset"), d.read<RawPosition[]>(vault, "get_all_positions"),
    d.read<string>(pool, "get_total_supply"), d.read<string>(pool, "get_total_borrowed"),
    d.read<string>(pool, "get_available_liquidity"), d.read<number>(pool, "get_utilization_bps"),
    d.read<number>(pool, "get_interest_rate_bps"), d.read<string>(oracle, "get_staleness_threshold"), d.supportedAssetIds?.() ?? [], pauses,
  ]);
  if (!borrowAsset) throw new ApiError(503, "The lending pool has no borrow asset configured");
  const ids = [...new Set([borrowAsset, ...supportedIds, ...d.collateralIds, ...positions.flatMap(p => p.collateral.map(c => c.asset))])];
  state.stalenessThresholdSec = Number(threshold);
  const assets = await Promise.all(ids.map(async asset => {
    const [[symbol, name, decimals], supported, price] = await Promise.all([
      metadata(d, asset), d.read<boolean>(vault, "is_supported_asset", { asset }),
      d.read<RawPrice | null>(oracle, "get_price", { asset })
        .catch(error => logReadFailure(oracle, "get_price", error, asset)),
    ]);
    const cfg = supported ? await d.read<RawConfig>(vault, "get_asset_config", { asset }) : undefined;
    const display = !price && d.contracts?.find(c => c.name === oracle)?.methods.some(m => m.method === "get_display_price")
      ? await d.read<RawPrice | null>(oracle, "get_display_price", { asset }).catch(error => logReadFailure(oracle, "get_display_price", error, asset))
      : null;
    const source = (price || display) && !cfg
      ? await d.read<{ target_decimals: number } | null>(oracle, "get_price_sources", { asset }).catch(() => null)
      : null;
    const config: AssetConfig = { symbol, name, asset, type: asset === borrowAsset ? "Stablecoin" : "Collateral",
      tokenDecimals: decimals, oraclePriceDecimals: cfg?.oracle_price_decimals ?? source?.target_decimals ?? 7, supported,
      maxLtvBps: cfg?.max_ltv_bps ?? 0, liquidationThresholdBps: cfg?.liquidation_threshold_bps ?? 0 };
    const fresh = price && await d.read<boolean>(oracle, "is_price_fresh", { asset }).catch(error => {
      logReadFailure(oracle, "is_price_fresh", error, asset);
      return false;
    });
    if (price && !fresh) console.warn("[stellar] Oracle price is not fresh", {
      symbol, asset, timestamp: price.timestamp, stalenessThresholdSec: Number(threshold),
    });
    const quote = price ?? display;
    const observation = quote && { symbol, asset, price: Number(quote.price) / 10 ** config.oraclePriceDecimals,
      timestamp: Number(quote.timestamp), writeTimestamp: Number(quote.write_timestamp), fresh: Boolean(fresh),
      stalenessThresholdSec: Number(threshold) };
    return { config, price: fresh ? observation : null, observation };
  }));
  state.assets = assets.map(a => a.config);
  if (new Set(state.assets.map(a => a.symbol)).size !== assets.length) throw new ApiError(503, "Duplicate symbols in the configured token list");
  state.prices = assets.flatMap(a => a.price ? [a.price] : []);
  state.displayPrices = assets.flatMap(({ observation }) => observation && !observation.fresh ? [observation] : []);
  const scale = 10 ** assets[0].config.tokenDecimals;
  state.pool = { borrowAsset: assets[0].config.symbol, totalSupply: Number(supply) / scale, totalBorrowed: Number(borrowed) / scale,
    availableLiquidity: Number(liquidity) / scale, utilizationBps: utilization, interestRateBps: rate, tvlUsd: Number(supply) / scale * (assets[0].price?.price ?? 0) };
  for (const pos of positions) {
    const holdings: Record<string, number> = {};
    for (const c of pos.collateral) {
      const token = assets.find(a => a.config.asset === c.asset)!;
      const symbol = token.config.symbol;
      holdings[symbol] = Number(c.amount) / 10 ** token.config.tokenDecimals;
      state.analytics.collateralPosted[symbol] = (state.analytics.collateralPosted[symbol] ?? 0) + holdings[symbol] * (token.price?.price ?? 0);
    }
    state.holdings[pos.user] = holdings;
  }
  try {
    const db = storage(d);
    if (db) { await db.generation(); await db.saveAssets(state.assets); }
  } catch { storageFailure(); }
  return state;
}

const shared = new WeakMap<Deployment, { until: number; state: Promise<ProtocolSnapshot> }>();

export function invalidateSnapshot(deployment: Deployment) {
  shared.delete(deployment);
}

async function buildSnapshot(d: Deployment, user: string | null) {
  let cached = shared.get(d);
  if (!cached || cached.until < Date.now()) {
    cached = { until: Date.now() + (process.env.DATABASE_URL ? 0 : 8000), state: persistedCache(d, "public-state-v3-pool-asset", 8000, () => publicState(d)) };
    shared.set(d, cached);
    const entry = cached;
    void entry.state.catch(() => { if (shared.get(d) === entry) shared.delete(d); });
  }
  const state = structuredClone(await cached.state);
  if (!user) return state;
  const token = state.assets.find(a => a.symbol === state.pool.borrowAsset)!;
  const scale = 10 ** token.tokenDecimals;
  const hasCollateral = Object.values(state.holdings[user] ?? {}).some(amount => amount > 0);
  const [supply, debt, limit, collateral, health, balances] = await Promise.all([
    d.read<string>(pool, "get_user_supply", { user }),
    d.read<RawDebt>(pool, "get_debt", { user }),
    hasCollateral ? d.read<string>(pool, "calculate_limit", { user }).catch(error => logReadFailure(pool, "calculate_limit", error)) : "0",
    hasCollateral ? d.read<string>(vault, "get_collateral_value", { user }).catch(error => logReadFailure(vault, "get_collateral_value", error)) : "0",
    hasCollateral ? d.read<string>(vault, "get_health_factor", { user }).catch(error => logReadFailure(vault, "get_health_factor", error)) : null,
    Promise.all(state.assets.map(async a => {
      try {
        const raw = await tokenRead<bigint>(d, a.asset, "balance", user);
        return [[a.symbol, Number(raw) / 10 ** a.tokenDecimals]] as const;
      } catch {
        return [];
      }
    })),
  ]);
  const totalRaw = BigInt(debt.principal) + BigInt(debt.accrued_interest);
  state.supplies[user] = Number(supply) / scale;
  state.wallets[user] = Object.fromEntries(balances.flat());
  state.vaultRisk = { [user]: { collateralUsd: collateral == null ? null : Number(collateral) / QUOTE_SCALE,
    healthFactor: totalRaw === BigInt(0) ? "inf" : health == null ? null : Number(health) / BPS_DENOM } };
  state.debts[user] = { totalRaw: totalRaw.toString(), principal: Number(debt.principal) / scale, accruedInterest: Number(debt.accrued_interest) / scale,
    interestRateBps: debt.interest_rate_bps, lastAccrualAt: Number(debt.last_accrual_at), total: Number(totalRaw) / scale };
  if (hasCollateral && limit === null) {
    const unpriced = Object.entries(state.holdings[user] ?? {})
      .filter(([symbol, amount]) => amount > 0 && !state.prices.some(price => price.symbol === symbol && price.fresh))
      .map(([symbol]) => symbol);
    state.borrowUnavailableReason = { [user]: unpriced.length
      ? `Oracle price missing or stale for ${unpriced.join(", ")}. The oracle feed must be updated before borrowing.`
      : "The lending pool could not calculate a borrow limit for this position." };
  }
  state.borrowAvailable = { [user]: limit === null ? null :
    Math.max(0, Math.min(state.pool.availableLiquidity, Number(BigInt(limit) - totalRaw) / scale)) };
  return state;
}

export async function loadSnapshot(d: Deployment, user: string | null) {
  return user ? persistedCache(d, "wallet-v3-pool-asset:" + user, 4000, () => buildSnapshot(d, user)) : buildSnapshot(d, user);
}
