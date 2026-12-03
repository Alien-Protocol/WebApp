import assert from "node:assert/strict";
import { test } from "node:test";

import { Account, Keypair, Networks, SorobanDataBuilder, StrKey, TransactionBuilder, nativeToScVal, xdr } from "@stellar/stellar-sdk";
import { protocol } from "../lib/stellar/server/protocol";
import { handle, errorResponse } from "../lib/stellar/server/routes";

function client(env, server) {
  const deployment = protocol(env, server);
  return async (path, options) => {
    try { return await handle(new Request("http://localhost" + path, options), path.slice(8).split("/"), deployment); }
    catch (error) { return errorResponse(error); }
  };
}

const wallet = Keypair.random();
const user = wallet.publicKey();
const contract = StrKey.encodeContract(Buffer.alloc(32, 1));
const amount = "9007199254740993123";
let submitted;
const rpc = {
  async getAccount(source) { return new Account(source, "12"); },
  async simulateTransaction(tx) {
    const call = tx.operations[0].func.invokeContract;
    const name = call.functionName.toString();
    const retval = name === "deploy" ? xdr.ScVal.scvAddress(call.contractAddress)
      : name === "borrow" ? xdr.ScVal.scvVoid() : nativeToScVal(BigInt(amount), {type:"i128"});
    if (name === "borrow") assert.equal(call.args[2].type, "scvI128");
    if (name === "deploy") assert.equal(call.args[3].vec[0].type, "scvSymbol");
    return { _parsed: true, latestLedger: 234, transactionData: new SorobanDataBuilder(),
      result: { retval, auth: [] }, events: [], minResourceFee: "0" };
  },
  async sendTransaction(tx) {
    submitted = Buffer.from(tx.hash()).toString("hex");
    return { status: "PENDING", hash: submitted };
  },
  async getTransaction() { return { status: "NOT_FOUND", latestLedger: 234 }; }
};
const fetch = client({ LENDING_POOL_ID: contract, DEPLOYMENT_FACTORY_ID: contract }, rpc);
function post(path, body) {
  return fetch(path, { method: "POST", headers: {"Content-Type":"application/json"}, body: JSON.stringify(body) });
}
const pool = "/api/v1/contracts/lending-pool/";
test("catalog lists all 104 invocations and their wire types", async () => {
  const { contracts } = await (await fetch("/api/v1/contracts")).json();
  assert.deepEqual(contracts.map(c => c.methods.length), [37,27,26,13,1]);
  assert.equal(contracts[1].methods.find(m=>m.method === "borrow").args.amount, "i128");
});
test("reads preserve token precision", async () => {
  const response = await fetch("/api/v1/accounts/" + user + "/lending");
  assert.deepEqual(await response.json(), { user, debt: amount, supply: amount });
});
test("prepare, sign, submit, poll", async () => {
  const response = await post(pool + "borrow/prepare", {source:user,args:{user,asset:contract,amount}});
  const body = await response.json();
  assert.equal(response.status, 200, JSON.stringify(body));
  assert.deepEqual(body.requiredAuthSigners, []);
  const tx = TransactionBuilder.fromXDR(body.transactionXdr, Networks.TESTNET);
  assert.equal(tx.source, user);
  assert.equal(tx.signatures.length, 0);
  tx.sign(wallet);
  const sent = await post("/api/v1/transactions", {signedXdr:tx.toXDR()});
  assert.equal(sent.status, 202);
  assert.equal((await sent.json()).hash, submitted);
  const poll = await fetch("/api/v1/transactions/" + submitted);
  assert.equal((await poll.json()).status, "NOT_FOUND");
});
test("factory accepts exact ScVal types in heterogeneous constructor config", async () => {
  const bytes = Buffer.alloc(32).toString("base64");
  const response = await post("/api/v1/contracts/deployment-factory/deploy/prepare", {source:user,
    args:{admin:user,salt:bytes,wasm_hash:bytes,config:[xdr.ScVal.scvSymbol("asset").toXDR("base64")]}});
  assert.equal(response.status, 200, await response.text());
});
test("invalid requests fail before submission", async () => {
  assert.equal((await post(pool + "borrow/prepare",{source:user,args:{user,asset:contract,amount:123}})).status,400);
  assert.equal((await post(pool + "borrow/read",{})).status,404);
  assert.equal((await post(pool + "get_user_debt/read",{args:{user:"bad"}})).status,400);
  assert.equal((await post("/api/v1/contracts/oracle-adapter/get_admin/read",{})).status,503);
  assert.equal((await post("/api/v1/transactions",{signedXdr:"invalid"})).status,400);
});

test("all catalog methods encode arguments and reach simulation", async () => {
  const env = Object.fromEntries(["COLLATERAL_VAULT","ORACLE_ADAPTER","DEPLOYMENT_FACTORY","LENDING_POOL","LIQUIDATION_ENGINE"]
    .map(name => [name + "_ID", contract]));
  let invoked;
  const stub = {...rpc, async simulateTransaction(tx) {
    invoked = tx.operations[0].func.invokeContract.functionName.toString();
    return { _parsed: true, error: "fixture rejection", latestLedger: 234, events: [] };
  }};
  function example(shape) {
    if (typeof shape === "string") {
      const samples = {address:user,string:"feed",symbol:"USD",i128:"1",u64:"2",u128:"2",u32:2,bytes:"AA==",
        val:xdr.ScVal.scvBool(true).toXDR("base64")};
      assert.ok(Object.hasOwn(samples, shape), shape);
      return samples[shape];
    }
    if (shape.fields) return Object.fromEntries(Object.entries(shape.fields).map(([k,v])=>[k, example(v)]));
    if (shape.variants) {
      const [tag, types] = Object.entries(shape.variants)[0];
      return {tag, values:types.map(example)};
    }
    if (shape.list) return [example(shape.list)];
    if (shape.map) return [shape.map.map(example)];
    if (shape.optional) return example(shape.optional);
    return Buffer.alloc(shape.bytes).toString("base64");
  }
  const invoke = client(env, stub);
    const {contracts} = await (await invoke("/api/v1/contracts")).json();
    for (const {methods} of contracts) for (const m of methods) {
      invoked = undefined;
      const args = example({fields:m.args});
      const resp = await invoke(m.path, {method:"POST", headers:{"Content-Type":"application/json"},
        body:JSON.stringify({source:user,args})});
      assert.equal(resp.status,422,m.path + " " + await resp.text());
      assert.equal(invoked,m.method);
    }

});

test("display amounts use two decimals without hiding small positive balances", async () => {
  const { formatAmount, formatUsd } = await import("../lib/format");
  assert.equal(formatAmount(726.6223792), "726.62");
  assert.equal(formatUsd(726.6223792), "$726.62");
  assert.equal(formatUsd(0.0000004), "<$0.01");
  assert.equal(formatUsd(0), "$0.00");
});

test("an unavailable oracle leaves debt and wallet balances readable", async () => {
  const { loadSnapshot } = await import("../lib/stellar/server/snapshot");
  let limit = null;
  const fixture = {
    networkPassphrase: Networks.TESTNET, collateralIds: [],
    connection: { async simulateTransaction(tx) {
      const method = tx.operations[0].func.invokeContract.functionName.toString();
      const values = { symbol: "USDC", name: "USD Coin", decimals: 7, balance: 1250000n };
      return { _parsed: true, transactionData: new SorobanDataBuilder(), result: { retval: method === "decimals" ? xdr.ScVal.scvU32(7) : nativeToScVal(values[method]) } };
    } },
    contracts: [{ name: "oracle-adapter", methods: [{ method: "get_display_price" }] }],
    async read(_contract, method) {
      if (method === "get_price") throw new Error("Error(Contract, #13)");
      if (method === "get_display_price") return { price: "10000001", timestamp: "10", write_timestamp: "20" };
      const data = {
        get_borrow_asset: contract, get_all_positions: [{ user, collateral: [{ asset: contract, amount: "5000000" }] }],
        get_total_supply: "10000000", get_total_borrowed: "4", get_available_liquidity: "6000000",
        get_utilization_bps: 0, get_interest_rate_bps: 500, get_staleness_threshold: "60",
        is_supported_asset: false, get_price: null, is_operation_paused: false,
        get_user_supply: "0", get_debt: { principal: "4", accrued_interest: "0", interest_rate_bps: 500, last_accrual_at: "10" },
      };
      if (method === "calculate_limit") {
        if (limit == null) throw new Error("No quote");
        return limit;
      }
      return data[method];
    },
  };
  const state = await loadSnapshot(fixture, user);
  assert.equal(state.debts[user].total, 0.0000004);
  assert.equal(state.borrowAvailable[user], null);
  assert.equal(state.wallets[user].USDC, 0.125);
  assert.deepEqual(state.prices, []);
  assert.equal(state.displayPrices[0].timestamp, 10);
  assert.equal(state.displayPrices[0].price, 1.0000001);
  assert.equal(state.displayPrices[0].fresh, false);
  assert.equal(state.debts[user].totalRaw, "4");
  assert.deepEqual(state.vaultRisk[user], { collateralUsd: null, healthFactor: null });
  limit = "1000000";
  assert.equal((await loadSnapshot(fixture, user)).borrowAvailable[user], 0.0999996);
});

test("snapshot reads the USDC price from the contract oracle", async () => {
  const { loadSnapshot } = await import("../lib/stellar/server/snapshot");
  const usdc = StrKey.encodeContract(Buffer.alloc(32, 2));
  const called = [];
  const fixture = {
    networkPassphrase: Networks.TESTNET, collateralIds: [],
    connection: { async simulateTransaction(tx) {
      const method = tx.operations[0].func.invokeContract.functionName.toString();
      const values = { symbol: "USDC", name: "USD Coin", decimals: 7 };
      return { _parsed: true, transactionData: new SorobanDataBuilder(),
        result: { retval: method === "decimals" ? xdr.ScVal.scvU32(7) : nativeToScVal(values[method]) } };
    } },
    async read(_contract, method, args) {
      if (method === "get_price" || method === "is_price_fresh") called.push([method, args.asset]);
      return {
        get_borrow_asset: usdc, get_all_positions: [], get_total_supply: "0", get_total_borrowed: "0",
        get_available_liquidity: "0", get_utilization_bps: 0, get_interest_rate_bps: 0,
        get_staleness_threshold: "60", is_supported_asset: true,
        get_asset_config: { token_decimals: 7, oracle_price_decimals: 6,
          max_ltv_bps: 0, liquidation_threshold_bps: 0 },
        get_price: { price: "1000000", timestamp: "100", write_timestamp: "101" },
        is_price_fresh: true, is_operation_paused: false,
      }[method];
    },
  };
  const state = await loadSnapshot(fixture, null);
  assert.deepEqual(called, [["get_price", usdc], ["is_price_fresh", usdc]]);
  assert.equal(state.prices[0].price, 1);
  assert.equal(state.prices[0].symbol, "USDC");
  assert.equal(state.prices[0].fresh, true);
  const ustry = StrKey.encodeContract(Buffer.alloc(32, 3));
  const registry = protocol({ COLLATERAL_VAULT_ID: contract }, {
    async getLedgerEntries(key) {
      assert.equal(key.contractData.key.vec[0].sym.toString(), "SupportedAssets");
      return { entries: [{ val: { type: "contractData", contractData: {
        val: xdr.ScVal.scvVec([nativeToScVal(ustry, { type: "address" })]),
      } } }] };
    },
  });
  const discovered = await loadSnapshot({ ...fixture, supportedAssetIds: registry.supportedAssetIds,
    connection: { async simulateTransaction(tx) {
      const call = tx.operations[0].func.invokeContract;
      if (call.functionName.toString() === "symbol" && call.contractAddress.contractId.toString("hex") === Buffer.alloc(32, 3).toString("hex"))
        return { _parsed: true, transactionData: new SorobanDataBuilder(), result: { retval: nativeToScVal("USTRY") } };
      return fixture.connection.simulateTransaction(tx);
    } },
  }, null);
  assert.equal(discovered.assets.find(asset => asset.symbol === "USTRY")?.supported, true);
});

test("admin catalog exposes configured contract admins and supported management operations", async () => {
  const methods = [
    { method: "get_admin", action: "read", invoke: async () => ({ result: user }) },
    { method: "pause_operation", action: "prepare", args: { reason: "symbol" } },
    { method: "borrow", action: "prepare", args: {} },
  ];
  const deployment = { contracts: [{ name: "lending-pool", contractId: contract, methods },
    { name: "oracle-adapter", contractId: null, methods }] };
  const response = await handle(new Request("http://localhost/api/v1/admins"), ["admins"], deployment);
  assert.deepEqual(await response.json(), [{ contract: "lending-pool", address: user,
    actions: [{ method: "pause_operation", args: { reason: "symbol" } }] }]);
});

test("new oracle provider choices require explicit v2 deployment configuration", () => {
  const old = protocol({});
  const next = protocol({ ORACLE_ADAPTER_SPEC_VERSION: "2" });
  const methods = deployment => deployment.contracts.find(c => c.name === "oracle-adapter").methods;
  assert.equal(methods(old).some(m => m.method === "get_display_price"), false);
  assert.equal(methods(next).some(m => m.method === "get_display_price"), true);
  const sources = methods(next).find(m => m.method === "set_price_sources").args.sources.list.variants;
  assert.deepEqual(Object.keys(sources).sort(), ["RedStone", "Reflector"]);
  assert.equal(methods(next).some(m => ["pause", "unpause"].includes(m.method)), false);
});


test("EURC pool discovers its token and scales balances, debt, liquidity and USD TVL", async () => {
  const { loadSnapshot } = await import("../lib/stellar/server/snapshot");
  const eurc = StrKey.encodeContract(Buffer.alloc(32, 9));
  const fixture = {
    networkPassphrase: Networks.TESTNET, collateralIds: [],
    connection: { async simulateTransaction(tx) {
      const method = tx.operations[0].func.invokeContract.functionName.toString();
      const values = { symbol: "EURC", name: "Euro Coin", balance: 125000000n };
      return { _parsed: true, transactionData: new SorobanDataBuilder(),
        result: { retval: method === "decimals" ? xdr.ScVal.scvU32(6) : nativeToScVal(values[method]) } };
    } },
    async read(_contract, method) {
      return {
        get_borrow_asset: eurc, get_all_positions: [], get_total_supply: "1000000000",
        get_total_borrowed: "200000000", get_available_liquidity: "800000000",
        get_utilization_bps: 2000, get_interest_rate_bps: 500, get_staleness_threshold: "60",
        is_supported_asset: false, get_price_sources: { target_decimals: 6 },
        get_price: { price: "1100000", timestamp: "100", write_timestamp: "101" },
        is_price_fresh: true, is_operation_paused: false, get_user_supply: "50000000",
        get_debt: { principal: "10000000", accrued_interest: "500000", interest_rate_bps: 500, last_accrual_at: "100" },
      }[method];
    },
  };
  const state = await loadSnapshot(fixture, user);
  assert.equal(state.pool.borrowAsset, "EURC");
  assert.equal(state.pool.totalSupply, 1000);
  assert.equal(state.pool.availableLiquidity, 800);
  assert.equal(state.pool.tvlUsd, 1100);
  assert.equal(state.wallets[user].EURC, 125);
  assert.equal(state.supplies[user], 50);
  assert.equal(state.debts[user].total, 10.5);
  assert.equal(state.debts[user].totalRaw, "10500000");
  assert.equal(state.prices[0].price, 1.1);
});
