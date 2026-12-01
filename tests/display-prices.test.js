import { test, expect, spyOn } from "bun:test";
import redstone from "redstone-api";
import { nativeToScVal, xdr, Networks, StrKey } from "@stellar/stellar-sdk";
import { displayPrice } from "../lib/stellar/server/display-prices";

test("RedStone failure falls back to a fresh USD Reflector quote", async () => {
  const request = spyOn(redstone, "getPrice").mockRejectedValue(new Error("Feed unavailable"));
  const id = StrKey.encodeContract(Buffer.alloc(32, 1));
  const now = Math.floor(Date.now() / 1000);
  const deployment = {
    networkPassphrase: Networks.TESTNET,
    read: async (_, method) => method === "get_providers" ? [["reflector", id]] : null,
    connection: { simulateTransaction: async tx => {
      const method = tx.operations[0].func.invokeContract.functionName.toString();
      const values = { base: nativeToScVal(["Other", "USD"]), decimals: xdr.ScVal.scvU32(7),
        lastprice: nativeToScVal({ price: 12500000n, timestamp: BigInt(now) }) };
      return { transactionData: {}, result: { retval: values[method] } };
    } },
  };
  try {
    const result = await displayPrice(deployment, { symbol: "CETES", asset: id }, 60);
    expect(result.source).toBe("Reflector");
    expect(result.price).toBe(1.25);
    expect(result.offChain).toBe(true);
    request.mockResolvedValue({ value: 2, timestamp: now * 1000 });
    expect((await displayPrice(deployment, { symbol: "CETES", asset: id }, 60)).source).toBe("RedStone");
    request.mockResolvedValue({ value: 2, timestamp: (now - 120) * 1000 });
    expect((await displayPrice(deployment, { symbol: "CETES", asset: id }, 60)).source).toBe("Reflector");
  } finally { request.mockRestore(); }
});

test("collateral display uses a complete price estimate when the vault value is missing", async () => {
  const { collateralDisplay } = await import("../lib/protocol/selectors");
  const position = { user: "alice", collateral: [{ asset: "token", amount: 4 }] };
  const state = { prices: [], displayPrices: [{ asset: "token", fresh: true, price: 1.25 }],
    vaultRisk: { alice: { collateralUsd: null } } };
  expect(collateralDisplay(position, state).totalUsd).toBe(5);
  expect(collateralDisplay(position, state).estimated).toBe(true);
  position.collateral.push({ asset: "unpriced", amount: 1 });
  expect(collateralDisplay(position, state).totalUsd).toBeNull();
  expect(collateralDisplay(position, state).holdings[0].valueUsd).toBe(5);
  state.vaultRisk.alice.collateralUsd = 0;
  expect(collateralDisplay(position, state).totalUsd).toBe(0);
});
