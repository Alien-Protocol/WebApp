import { ADDRESSES } from "@/lib/protocol/constants";
import {
  blendedBps,
  collateralValueUsd,
  computeHf,
  holdingsToCollateral,
  weightedLiqUsd,
} from "@/lib/protocol/math";
import type { Position, ProtocolSnapshot } from "@/lib/protocol/types";
import { collateralQuote } from "./display-prices";

export function derivePosition(
  user: string,
  snapshot: ProtocolSnapshot,
): Position {
  const holdings = snapshot.holdings[user] ?? {};
  const collateral = holdingsToCollateral(
    holdings,
    snapshot.prices,
    snapshot.assets,
  );
  const value = collateralValueUsd(collateral);
  const debtAmount = snapshot.debts[user]?.total ?? 0;
  const debtPrice = snapshot.prices.find(price => price.symbol === snapshot.pool.borrowAsset && price.fresh)?.price;
  const debt = debtAmount === 0 ? 0 : debtPrice == null ? Number.NaN : debtAmount * debtPrice;
  const weighted = weightedLiqUsd(collateral, snapshot.assets);
  return {
    user,
    collateral,
    collateralValueUsd: value,
    healthFactor: computeHf(weighted, debt),
    maxLtvBps: blendedBps(collateral, snapshot.assets, "maxLtvBps"),
    liquidationThresholdBps: blendedBps(
      collateral,
      snapshot.assets,
      "liquidationThresholdBps",
    ),
  };
}

export function collateralDisplay(position: Position, snapshot: ProtocolSnapshot) {
  const vaultValue = snapshot.vaultRisk?.[position.user]?.collateralUsd;
  const holdings = position.collateral.map(holding => {
    const quote = collateralQuote(snapshot, holding.asset);
    return { ...holding, valueUsd: quote ? holding.amount * quote.price.price : null,
      cached: quote?.cached ?? false, price: quote?.price };
  });
  const estimate = holdings.reduce<number | null>((total, holding) =>
    total === null || holding.valueUsd === null ? null : total + holding.valueUsd, 0);
  return { holdings, totalUsd: vaultValue ?? estimate, cached: holdings.some(holding => holding.cached),
    estimated: vaultValue == null && holdings.length > 0 && estimate !== null };
}

export function healthDisplay(position: Position, snapshot: ProtocolSnapshot, holdings: ReturnType<typeof collateralDisplay>["holdings"]) {
  const missing = holdings.filter(h => !h.price).map(h => h.symbol);
  const stale = holdings.filter(h => h.cached).map(h => h.symbol);
  const messages = [];
  if (missing.length) messages.push(`Price unavailable for ${missing.join(", ")}.`);
  if (stale.length) messages.push(`Waiting for a fresh price for ${stale.join(", ")}.`);
  if (messages.length) return { hf: null, message: messages.join(" ") };

  const risk = snapshot.vaultRisk?.[position.user];
  const hf = risk ? risk.healthFactor : position.healthFactor;
  if (hf === "inf" || (hf !== null && Number.isFinite(hf))) return { hf };
  return { hf: null, message: "A current health reading is unavailable." };
}

export function listUsers(snapshot: ProtocolSnapshot): string[] {
  return [
    ...new Set([
      ...Object.keys(snapshot.holdings),
      ...Object.keys(snapshot.debts),
      ADDRESSES.you,
      ADDRESSES.whale,
      ADDRESSES.atRisk,
    ]),
  ];
}
