import { BPS_DENOM, SECONDS_PER_YEAR } from "./constants";
import type { Debt } from "./types";

// The lending pool rejects partial repayments that leave less than 1 USDC.
export const MIN_REMAINING_DEBT_RAW = BigInt(10_000_000);
const INTEREST_BUFFER_SECONDS = BigInt(600);

export function amountToRaw(value: string, decimals: number): bigint | null {
  const match = /^(\d+)(?:\.(\d+))?$/.exec(value.replace(/,/g, "").trim());
  if (!match || (match[2]?.length ?? 0) > decimals) return null;
  return BigInt(match[1] + (match[2] ?? "").padEnd(decimals, "0"));
}

export function rawToAmount(raw: bigint, decimals: number): string {
  const scale = BigInt(10) ** BigInt(decimals);
  const fraction = (raw % scale).toString().padStart(decimals, "0").replace(/0+$/, "");
  return (raw / scale).toString() + (fraction ? "." + fraction : "");
}

export function repayMax(debt: Debt | undefined, walletBalance: number, decimals: number): string {
  if (!debt || debt.total <= 0 || walletBalance <= 0) return "0";
  const scale = BigInt(10) ** BigInt(decimals);
  const total = debt.totalRaw ? BigInt(debt.totalRaw) : BigInt(Math.round(debt.total * Number(scale)));
  const wallet = BigInt(Math.floor(walletBalance * Number(scale) + 1e-7));
  if (wallet < total) {
    const maxPartial = total > MIN_REMAINING_DEBT_RAW ? total - MIN_REMAINING_DEBT_RAW : BigInt(0);
    return rawToAmount(wallet < maxPartial ? wallet : maxPartial, decimals);
  }
  // Repay caps the transfer to current debt. Allow room for interest accrued
  // between loading this snapshot and inclusion in a later ledger.
  const principal = BigInt(Math.round(debt.principal * Number(scale)));
  const numerator = principal * BigInt(debt.interestRateBps) * INTEREST_BUFFER_SECONDS;
  const denominator = BigInt(BPS_DENOM * SECONDS_PER_YEAR);
  const buffer = (numerator + denominator - BigInt(1)) / denominator + BigInt(1);
  const target = total + buffer;
  return rawToAmount(wallet < target ? wallet : target, decimals);
}

export function leavesDust(amount: string, totalRaw: string | undefined, decimals: number): boolean {
  if (!totalRaw) return false;
  const raw = amountToRaw(amount, decimals);
  if (raw === null) return false;
  const remaining = BigInt(totalRaw) - raw;
  return remaining > BigInt(0) && remaining < MIN_REMAINING_DEBT_RAW;
}
