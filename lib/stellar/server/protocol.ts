import { Address, Networks, rpc, scValToNative, StrKey, xdr } from "@stellar/stellar-sdk";
import type { AssembledTransaction } from "@stellar/stellar-sdk/contract";
import { Client, Spec } from "@stellar/stellar-sdk/contract";
import bindings from "./specifications.json";
import oracleV2 from "./oracle-v2.json";
import { ApiError, decode, fields, invalid, jsonValue } from "./wire";

const quoteMethods = new Set(["can_originate", "health_factor_for_debt", "read_prices",
  "calculate_limit", "calculate_bonus", "calculate_partial_repayment"]);

export function protocol(env: NodeJS.ProcessEnv, server?: rpc.Server) {
  const rpcUrl = env.STELLAR_RPC_URL || "https://soroban-testnet.stellar.org";
  const networkPassphrase = env.STELLAR_NETWORK_PASSPHRASE || Networks.TESTNET;
  const connection = server ?? new rpc.Server(rpcUrl, { allowHttp: new URL(rpcUrl).protocol === "http:" });
  const contracts = Object.entries(bindings).map(([name, originalEntries]) => {
    const entries = name === "oracle-adapter" && env.ORACLE_ADAPTER_SPEC_VERSION === "2" ? oracleV2 : originalEntries;
    const variable = name.toUpperCase().replaceAll("-", "_") + "_ID";
    const contractId = env[variable];
    if (contractId && !StrKey.isValidContract(contractId)) throw new Error("Invalid " + variable);
    // Metadata inspection does not contact RPC. Invocations require a configured ID.
    const options = { contractId: contractId || StrKey.encodeContract(Buffer.alloc(32)), networkPassphrase, rpcUrl, server: connection };
    const spec = new Spec(entries);
    const methods = spec.funcs().filter(fn => !fn.name.toString().startsWith("__")).map(fn => {
      const method = fn.name.toString();
      const read = /^(get_|is_)/.test(method) || quoteMethods.has(method);
      const action = read ? "read" : "prepare";
      const args = fields(spec, fn.inputs);
      const path = "/api/v1/contracts/" + name + "/" + method + "/" + action;
      async function invoke(input: unknown, source?: unknown) {
        const decoded = decode({ fields: args }, input, "args");
        try { spec.funcArgsToScVals(method, decoded as Record<string, unknown>); }
        catch (error) { invalid(error instanceof Error ? error.message : "Invalid contract arguments"); }
        if (!read && (typeof source !== "string" || !StrKey.isValidEd25519PublicKey(source)))
          invalid("source must be the signing wallet's G-address");
        if (!contractId) throw new ApiError(503, "Configure " + variable + " for this contract");
        const client = new Client(spec, { ...options, publicKey: read ? undefined : source as string });
        const call = Reflect.get(client, method) as (args?: unknown) => Promise<AssembledTransaction<unknown>>;
        const tx = await call(Object.keys(args).length ? decoded : undefined);
        const sim = tx.simulation;
        if (!sim) throw new ApiError(502, "RPC returned no simulation");
        if (rpc.Api.isSimulationError(sim)) {
          if (name === "lending-pool" && (method === "repay" || method === "repay_for") && /Error\(Contract, #19\)/.test(sim.error))
            throw new ApiError(422, "This repayment would leave less than the minimum remaining debt. Repay less or pay the full balance, allowing for accrued interest.");
          throw new ApiError(422, sim.error);
        }
        if (rpc.Api.isSimulationRestore(sim)) throw new ApiError(409, "Restore archived ledger entries and prepare again");
        let result = tx.result;
        if (result && typeof result === "object" && "isErr" in result) {
          const wrapped = result as { isErr(): boolean; unwrapErr(): { message: string }; unwrap(): unknown };
          if (wrapped.isErr()) throw new ApiError(422, wrapped.unwrapErr().message);
          result = wrapped.unwrap();
        }
        if (read) return { result: jsonValue(result), ledger: sim.latestLedger };
        return { transactionXdr: tx.toXDR(), networkPassphrase, requiredAuthSigners: tx.needsNonInvokerSigningBy() };
      }
      return { method, action, args, path, invoke };
    });
    return { name, contractId: contractId || null, methods };
  });
  async function read<T>(contract: string, method: string, args: Record<string, unknown> = {}): Promise<T> {
    const route = contracts.find(c => c.name === contract)?.methods.find(m => m.method === method && m.action === "read");
    if (!route) throw new Error("Unknown read method " + method);
    return (await route.invoke(args)).result as T;
  }
  async function supportedAssetIds(): Promise<string[]> {
    const id = contracts.find(c => c.name === "collateral-vault")?.contractId;
    if (!id) return [];
    // This vault ABI has no list getter. DataKey::SupportedAssets is a
    // persistent Vec<Address>; read the registry directly through RPC.
    const key = xdr.LedgerKey.contractData(new xdr.LedgerKeyContractData({
      contract: Address.fromString(id).toScAddress(),
      key: xdr.ScVal.scvVec([xdr.ScVal.scvSymbol("SupportedAssets")]),
      durability: xdr.ContractDataDurability.persistent,
    }));
    const result = await connection.getLedgerEntries(key);
    if (!result.entries.length) return [];
    const entry = result.entries[0].val;
    if (entry.type !== "contractData") throw new ApiError(502, "Invalid vault registry entry");
    const assets: unknown = scValToNative(entry.contractData.val);
    if (!Array.isArray(assets) || !assets.every(asset => typeof asset === "string" && StrKey.isValidContract(asset)))
      throw new ApiError(502, "The vault returned an invalid supported asset list");
    return assets;
  }
  return { contracts, connection, networkPassphrase, read, supportedAssetIds, collateralIds: [env.COLLATERAL_ASSET_IDS, env.ORACLE_ASSET_IDS].filter(Boolean).join(",").split(",").map(id => id.trim()).filter(Boolean) };
}
