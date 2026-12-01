import { test, expect } from "bun:test";
import { collateralDisplay } from "../lib/protocol/selectors";

test("collateral display estimates value only from a fresh contract oracle price", () => {
  const position = { user: "alice", collateral: [{ asset: "token", amount: 4 }] };
  const state = { prices: [{ asset: "token", fresh: true, price: 1.25 }],
    vaultRisk: { alice: { collateralUsd: null } } };
  expect(collateralDisplay(position, state).totalUsd).toBe(5);
  expect(collateralDisplay(position, state).estimated).toBe(true);
  state.prices[0].fresh = false;
  expect(collateralDisplay(position, state).totalUsd).toBeNull();
  state.prices[0].fresh = true;
  position.collateral.push({ asset: "unpriced", amount: 1 });
  expect(collateralDisplay(position, state).totalUsd).toBeNull();
  expect(collateralDisplay(position, state).holdings[0].valueUsd).toBe(5);
  state.vaultRisk.alice.collateralUsd = 0;
  expect(collateralDisplay(position, state).totalUsd).toBe(0);
});
