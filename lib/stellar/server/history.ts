import { Address, Transaction, TransactionBuilder, scValToNative } from "@stellar/stellar-sdk";
import type { Deployment } from "./routes";
import type { AssetConfig, ProtocolEvent } from "../../protocol/types";
import type { StoredTransaction } from "../../db/store";
import { storage, storageFailure, STORAGE_WARNING } from "../../db/storage";

/** Decode the envelope that was accepted/confirmed by RPC, never client-supplied event JSON. */
export function transactionRecord(d: Deployment, tx: Transaction, status: StoredTransaction["status"], at = Date.now() / 1000): StoredTransaction | null {
  if (tx.operations.length !== 1) return null;
  const op = tx.operations[0];
  if (op.type !== "invokeHostFunction" || op.func.type !== "hostFunctionTypeInvokeContract") return null;
  const call = op.func.invokeContract;
  const contract = d.contracts.find(c => c.contractId === Address.fromScAddress(call.contractAddress).toString());
  const method = contract?.methods.find(m => m.action === "prepare" && m.method === call.functionName.toString());
  if (!contract || !method) return null;
  const args = Object.fromEntries(Object.keys(method.args).map((key, index) => [key, scValToNative(call.args[index])]));
  const safeArgs = JSON.parse(JSON.stringify(args, (_, value) => typeof value === "bigint" ? value.toString() : value));
  return { hash: Buffer.from(tx.hash()).toString("hex"), wallet: op.source ?? tx.source, contract: contract.name, method: method.method,
    args: safeArgs, status, created_at: new Date(at * 1000).toISOString(),
    confirmed_at: status === "pending" ? null : new Date(at * 1000).toISOString() };
}
export async function persistTransaction(d: Deployment, tx: Transaction, status: StoredTransaction["status"], at?: number) {
  const db = storage(d);
  if (!db) return STORAGE_WARNING;
  try {
    const row = transactionRecord(d, tx, status, at);
    if (!row) return;
    await db.generation();
    await db.record(row);
  } catch { storageFailure(); return STORAGE_WARNING; }
}
export async function reconcile(d: Deployment, hash: string) {
  const result = await d.connection.getTransaction(hash);
  let warning: string | undefined;
  if (result.status === "SUCCESS" || result.status === "FAILED") {
    const tx = TransactionBuilder.fromXDR(result.envelopeXdr.toXDR("base64"), d.networkPassphrase);
    if (tx instanceof Transaction && Buffer.from(tx.hash()).toString("hex") === hash.toLowerCase() && transactionRecord(d, tx, "pending")) {
      warning = await persistTransaction(d, tx, result.status === "SUCCESS" ? "success" : "failed", result.createdAt);
      if (result.status === "SUCCESS") {
        try { await storage(d)?.invalidate(); } catch { storageFailure(); warning = STORAGE_WARNING; }
      }
    }
  }
  return { result, warning };
}
const types: Record<string, ProtocolEvent["type"]> = {
  deposit: "Deposited", withdraw: "Withdrawn", supply: "Supplied", withdraw_liquidity: "LiquidityWithdrawn",
  borrow: "Borrowed", repay: "Repaid", liquidate: "Liquidated", set_price: "PriceUpdated",
};
export function activityEvent(row: StoredTransaction, assets: AssetConfig[]): ProtocolEvent {
  const token = typeof row.args.asset === "string" ? assets.find(a => a.asset === row.args.asset)
    : row.contract === "lending-pool" ? assets.find(a => a.symbol === "USDC") : undefined;
  const amountRaw = typeof row.args.amount === "string" ? row.args.amount : undefined;
  return { id: row.hash, txHash: row.hash, user: row.wallet, at: new Date(row.confirmed_at ?? row.created_at).getTime() / 1000,
    type: types[row.method] ?? "ContractUpdated", module: row.contract === "lending-pool" ? "pool"
      : row.contract === "collateral-vault" ? "vault" : row.contract === "oracle-adapter" ? "oracle" : "engine",
    status: row.status, asset: token?.symbol ?? (typeof row.args.asset === "string" ? row.args.asset : undefined),
    amount: token && amountRaw ? Number(amountRaw) / 10 ** token.tokenDecimals : undefined,
    note: types[row.method] ? undefined : row.method.replaceAll("_", " ") };
}
export async function walletHistory(d: Deployment, wallet: string, assets: AssetConfig[], before?: { at: string; hash: string }) {
  const db = storage(d);
  if (!db) return { events: [], historyWarning: STORAGE_WARNING };
  try {
    await db.generation();
    await db.touchWallet(wallet);
    // Refresh persisted pending transactions even if the browser closed before confirmation.
    if (!before) {
      await Promise.all((await db.pending(wallet)).map(async row => {
        try { await reconcile(d, row.hash); await db.checked(row.hash); } catch { /* Retry on a later visit. */ }
      }));
    }
    const displayAssets = assets.length ? assets : await db.assets();
    const rows = await db.history(wallet, 51, before);
    const page = rows.slice(0, 50);
    const last = page.at(-1);
    return { events: page.map(row => activityEvent(row, displayAssets)),
      historyCursor: rows.length > 50 && last ? Buffer.from(JSON.stringify({ at: last.created_at, hash: last.hash })).toString("base64url") : undefined };
  } catch { storageFailure(); return { events: [], historyWarning: STORAGE_WARNING }; }
}
