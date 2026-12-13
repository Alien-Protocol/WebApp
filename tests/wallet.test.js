import { expect, mock, test } from "bun:test";
import { emptySnapshot } from "../lib/protocol/types";

for (const symbol of ["USDC", "EURC"]) test(`${symbol} pool signs the configured token with exact precision`, async () => {
  const account = "test-wallet";
  const network = "Test SDF Network ; September 2015";
  const signed = [];
  mock.module("../lib/stellar/kit", () => ({
    walletNetwork: () => network,
    ensureStellarKit: async () => ({
      getAddress: async () => ({ address: account }),
      signTransaction: async (xdr, options) => {
        signed.push({ xdr, ...options });
        return { signedTxXdr: "signed-envelope" };
      },
    }),
  }));
  const { createHttpClient } = await import("../lib/protocol/http/adapter");
  const client = createHttpClient();
  const state = emptySnapshot();
  state.pool.borrowAsset = symbol;
  const decimals = symbol === "EURC" ? 6 : 7;
  state.assets = [{ symbol, asset: "borrow-token", tokenDecimals: decimals }, { symbol: "CETES", asset: "collateral-token", tokenDecimals: 7 }];
  const requests = [];
  let liquidatable = true;
  const originalFetch = globalThis.fetch;
  const originalWindow = globalThis.window;
  globalThis.window = new EventTarget();
  globalThis.fetch = async (url, options) => {
    const body = options.body && JSON.parse(options.body);
    requests.push({ url, body });
    if (url.startsWith("/api/v1/state")) return Response.json(state);
    if (url.endsWith("/is_liquidatable/read")) return Response.json({ result: liquidatable });
    if (url.endsWith("/calculate_partial_repayment/read"))
      return Response.json({ result: "9007199254740993" });
    if (url.endsWith("/calculate_bonus/read"))
      return Response.json({ result: "720575940379280" });
    if (url.endsWith("/prepare")) return Response.json({ transactionXdr: "unsigned-envelope", networkPassphrase: network, requiredAuthSigners: [] });
    if (url.endsWith("/transactions")) return Response.json({ status: "PENDING", hash: "transaction-hash" }, { status: 202 });
    if (url.endsWith("/transactions/transaction-hash")) return Response.json({ status: "SUCCESS" });
    throw new Error("Unexpected request " + url);
  };
  let unsubscribe;
  try {
    client.setAccount(account);
    await new Promise(resolve => { unsubscribe = client.subscribe(resolve); });
    unsubscribe();
    const result = await client.vault.deposit(account, "CETES", "900719925.4740993");
    expect(requests[1]).toEqual({ url: "/api/v1/contracts/collateral-vault/deposit/prepare", body: {
      source: account, args: { user: account, asset: "collateral-token", amount: "9007199254740993" },
    } });
    expect(signed).toEqual([{ xdr: "unsigned-envelope", address: account, networkPassphrase: network }]);
    expect(requests[2].body).toEqual({ signedXdr: "signed-envelope" });
    expect(result.txHash).toBe("transaction-hash");
    await client.pool.borrow(account, symbol, "4");
    expect(requests.find(r => r.url.endsWith("/borrow/prepare")).body.args.amount).toBe(String(4 * 10 ** decimals));
    expect(requests.find(r => r.url.endsWith("/borrow/prepare")).body.args.asset).toBe("borrow-token");
    expect(() => client.pool.borrow(account, "WRONG", "4")).toThrow("does not match");
    await client.adminWrite("lending-pool", "pause_operation", account, { operation: { tag: "Borrow" }, reason: "Maintenance" });
    expect(requests.find(r => r.url.endsWith("/pause_operation/prepare")).body.source).toBe(account);
    expect(signed).toHaveLength(3);
    const quote = await client.marketplace.quote("borrower");
    expect(quote.maxRepayRaw).toBe("9007199254740993");
    expect(quote.payment).toBe(Number("9007199254740993") / 10 ** decimals);
    expect(requests.find((r) => r.url.endsWith("/calculate_bonus/read")).body.args).toEqual({
      repaid_amount: "9007199254740993",
    });
    await client.marketplace.buy(account, "borrower", quote);
    expect(requests.find((r) => r.url.endsWith("/liquidate/prepare")).body).toEqual({
      source: account,
      args: { liquidator: account, user: "borrower", max_repay_amount: "9007199254740993" },
    });
    liquidatable = false;
    expect(await client.marketplace.quote("healthy-borrower")).toBeNull();
  } finally {
    unsubscribe?.();
    globalThis.fetch = originalFetch;
    if (originalWindow === undefined) delete globalThis.window;
    else globalThis.window = originalWindow;
  }
}, 12000);
