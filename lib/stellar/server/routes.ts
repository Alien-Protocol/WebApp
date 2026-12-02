import { Address, StrKey, Transaction, TransactionBuilder } from "@stellar/stellar-sdk";
import { adminActions, type AdminContract } from "../../protocol/admin";
import { protocol } from "./protocol";
import { ApiError, invalid, record } from "./wire";
import { persistTransaction, reconcile, walletHistory } from "./history";
import { invalidateSnapshot, loadSnapshot } from "./snapshot";

export type Deployment = ReturnType<typeof protocol>;

async function bodyOf(request: Request) {
  const limit = 512 * 1024;
  const chunks: Uint8Array[] = [];
  const reader = request.body?.getReader();
  let size = 0;
  while (reader) {
    const { value, done } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > limit) {
      await reader.cancel();
      throw new ApiError(413, "Request too large");
    }
    chunks.push(value);
  }
  let body: unknown;
  try { body = size ? JSON.parse(Buffer.concat(chunks).toString()) : {}; }
  catch { invalid("Invalid JSON"); }
  return record(body, "body");
}

export async function handle(request: Request, paths: string[], deployment: Deployment) {
  const { contracts, networkPassphrase, connection } = deployment;
  const [resource, id, name, action] = paths;
  const get = request.method === "GET";
  const json = Response.json;
  if (get && resource === "contracts" && paths.length === 1) return json({ contracts, networkPassphrase });
  if (get && resource === "admins" && paths.length === 1) {
    const admins = await Promise.all(contracts.filter(c => c.contractId && Object.hasOwn(adminActions, c.name)).map(async c => {
      const method = c.methods.find(m => m.method === "get_admin");
      if (!method) throw new Error("Missing contract admin getter");
      const { result } = await method.invoke({});
      const supported: readonly string[] = adminActions[c.name as AdminContract];
      return { contract: c.name, address: result, actions: c.methods.filter(m => m.action === "prepare" && supported.includes(m.method))
        .map(({ method, args }) => ({ method, args })) };
    }));
    return json(admins, { headers: { "Cache-Control": "no-store" } });
  }
  if (get && resource === "state" && paths.length === 1) {
    const user = new URL(request.url).searchParams.get("user");
    if (user && !StrKey.isValidEd25519PublicKey(user)) invalid("Invalid wallet address");
    const state = await loadSnapshot(deployment, user);
    const history = user ? await walletHistory(deployment, user, state.assets) : { events: [] };
    return json({ ...state, ...history }, { headers: { "Cache-Control": "no-store" } });
  }
  if (get && resource === "activity" && paths.length === 1) {
    const url = new URL(request.url);
    const user = url.searchParams.get("user");
    if (!user || !StrKey.isValidEd25519PublicKey(user)) invalid("Invalid wallet address");
    let before: { at: string; hash: string } | undefined;
    const cursor = url.searchParams.get("cursor");
    if (cursor) {
      try { before = JSON.parse(Buffer.from(cursor, "base64url").toString()); } catch { invalid("Invalid history cursor"); }
      if (!before || typeof before.at !== "string" || !Number.isFinite(Date.parse(before.at)) || !/^[a-f0-9]{64}$/.test(before.hash)) invalid("Invalid history cursor");
    }
    return json(await walletHistory(deployment, user, [], before), { headers: { "Cache-Control": "no-store" } });
  }
  if (!get && resource === "contracts" && paths.length === 4) {
    const method = contracts.find(c => c.name === id)?.methods.find(m => m.method === name && m.action === action);
    if (method) {
      const body = await bodyOf(request);
      return json(await method.invoke(body.args ?? {}, body.source));
    }
  }
  if (get && resource === "accounts" && paths.length === 3 && ["lending", "position"].includes(name)) {
    const debt = deployment.read("lending-pool", "get_user_debt", { user: id });
    const lending = name === "lending";
    const [amount, detail] = await Promise.all([debt, deployment.read(lending ? "lending-pool" : "collateral-vault",
      lending ? "get_user_supply" : "get_position", { user: id })]);
    return json({ user: id, debt: amount, [lending ? "supply" : "position"]: detail });
  }
  if (resource === "transactions" && !get && paths.length === 1) {
    const { signedXdr } = await bodyOf(request);
    if (typeof signedXdr !== "string") invalid("Expected signedXdr");
    let tx;
    try { tx = TransactionBuilder.fromXDR(signedXdr, networkPassphrase); }
    catch { invalid("Invalid signedXdr"); }
    if (!(tx instanceof Transaction) || !tx.signatures.length || tx.operations.length !== 1)
      invalid("Expected a signed single-operation contract invocation");
    const op = tx.operations[0];
    if (op.type !== "invokeHostFunction" || op.func.type !== "hostFunctionTypeInvokeContract")
      invalid("Expected a contract invocation");
    const call = op.func.invokeContract;
    const address = Address.fromScAddress(call.contractAddress).toString();
    if (!contracts.some(c => c.contractId === address && c.methods.some(m => m.action === "prepare" && m.method === call.functionName.toString())))
      invalid("Unsupported contract or write method");
    const sent = await connection.sendTransaction(tx);
    const historyWarning = ["PENDING", "DUPLICATE"].includes(sent.status)
      ? await persistTransaction(deployment, tx, "pending") : undefined;
    const status = { ERROR: 422, TRY_AGAIN_LATER: 503, DUPLICATE: 200, PENDING: 202 }[sent.status];
    return json({ status: sent.status, hash: sent.hash, historyWarning, errorResultXdr: sent.errorResult?.toXDR("base64") }, { status });
  }
  if (resource === "transactions" && get && paths.length === 2) {
    if (!/^[a-f\d]{64}$/i.test(id)) invalid("Invalid transaction hash");
    const { result: tx, warning: historyWarning } = await reconcile(deployment, id);
    if (tx.status === "SUCCESS") invalidateSnapshot(deployment);
    return json({ hash: id, status: tx.status, historyWarning, latestLedger: tx.latestLedger,
      ledger: "ledger" in tx ? tx.ledger : undefined,
      resultXdr: "resultXdr" in tx ? tx.resultXdr.toXDR("base64") : undefined,
      returnValueXdr: "returnValue" in tx ? tx.returnValue?.toXDR("base64") : undefined });
  }
  throw new ApiError(404, "Route not found");
}

export function errorResponse(error: unknown) {
  if (error instanceof ApiError) return Response.json({ error: error.message }, { status: error.status });
  console.error("[stellar]", error instanceof Error ? error.message : "RPC error");
  return Response.json({ error: "Stellar request failed. Check RPC availability and deployment configuration." }, { status: 502 });
}
