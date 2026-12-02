import { expect, test } from "bun:test";
import { amountToRaw, leavesDust, repayMax } from "../lib/protocol/repayment";

const debt = {
  totalRaw: "1000000000",
  total: 100,
  principal: 100,
  accruedInterest: 0,
  interestRateBps: 800,
  lastAccrualAt: 0,
};

test("Max covers later interest but never requests more than the wallet has", () => {
  const full = amountToRaw(repayMax(debt, 110, 7), 7);
  expect(full).toBeGreaterThan(1000000000n);
  expect(full).toBeLessThan(1100000000n);
  expect(repayMax(debt, 100, 7)).toBe("100");
});

test("Max keeps partial repayments above the contract's one USDC minimum", () => {
  expect(repayMax(debt, 99.5, 7)).toBe("99");
  expect(repayMax(debt, 75, 7)).toBe("75");
  expect(leavesDust("99.5", debt.totalRaw, 7)).toBe(true);
  expect(leavesDust("99", debt.totalRaw, 7)).toBe(false);
  expect(leavesDust("100", debt.totalRaw, 7)).toBe(false);
});
