import redstone from "redstone-api";
import { Account, Address, Contract, TransactionBuilder, rpc, scValToNative, xdr } from "@stellar/stellar-sdk";
import type { Deployment } from "./routes";
import type { AssetConfig, PriceData } from "../../protocol/types";

async function reflectorRead(d: Deployment, id: string, method: string, args: xdr.ScVal[] = []) {
  const tx = new TransactionBuilder(new Account(Address.account(new Uint8Array(32)).toString(), "0"),
    { fee: "100", networkPassphrase: d.networkPassphrase })
    .addOperation(new Contract(id).call(method, ...args)).setTimeout(15).build();
  const sim = await d.connection.simulateTransaction(tx);
  if (!rpc.Api.isSimulationSuccess(sim) || !sim.result) throw new Error("Reflector read failed");
  return scValToNative(sim.result.retval);
}

export async function displayPrice(d: Deployment, asset: AssetConfig, maxAge: number): Promise<PriceData | null> {
  const now = Math.floor(Date.now() / 1000);
  function quote(price: number, timestamp: number, source: "RedStone" | "Reflector"): PriceData | null {
    if (!Number.isFinite(price) || price <= 0 || !Number.isFinite(timestamp) ||
        timestamp <= 0 || timestamp > now + 30 || now - timestamp > maxAge) return null;
    return { asset: asset.asset, symbol: asset.symbol, price, timestamp, writeTimestamp: timestamp,
      fresh: true, stalenessThresholdSec: maxAge, source, offChain: true };
  }
  try {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const price = await Promise.race([
      redstone.getPrice(asset.symbol),
      new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error("RedStone timeout")), 4000); }),
    ]).finally(() => clearTimeout(timer));
    const result = quote(price.value, Math.floor(price.timestamp / 1000), "RedStone");
    if (result) return result;
  } catch { /* Missing or unavailable feeds fall through to Reflector. */ }
  try {
    const providers = new Map(await d.read<[string, string][]>("oracle-adapter", "get_providers"));
    const id = providers.get("reflector");
    if (!id) return null;
    const config = await d.read<{ sources: { tag: string; values: { tag: string; values: string[] }[] }[] } | null>(
      "oracle-adapter", "get_price_sources", { asset: asset.asset });
    const feed = config?.sources.find(s => s.tag === "Reflector")?.values[0] ?? { tag: "Other", values: [asset.symbol] };
    const value = feed.tag === "Stellar" ? Address.fromString(feed.values[0]).toScVal() : xdr.ScVal.scvSymbol(feed.values[0]);
    const [base, decimals, price] = await Promise.all([
      reflectorRead(d, id, "base"), reflectorRead(d, id, "decimals"),
      reflectorRead(d, id, "lastprice", [xdr.ScVal.scvVec([xdr.ScVal.scvSymbol(feed.tag), value])]),
    ]);
    if (!Array.isArray(base) || base[0] !== "Other" || base[1] !== "USD" || !price ||
        !Number.isInteger(decimals) || decimals < 0 || decimals > 18) return null;
    return quote(Number(price.price) / 10 ** decimals, Number(price.timestamp), "Reflector");
  } catch { return null; }
}
