import { ADDRESSES } from "@/lib/protocol/constants";
import {
  blendedBps,
  collateralValueUsd,
  computeHf,
  holdingsToCollateral,
  weightedLiqUsd,
} from "@/lib/protocol/math";
import type { Position, ProtocolSnapshot } from "@/lib/protocol/types";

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
  const debt = snapshot.debts[user]?.total ?? 0;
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
    const quote = snapshot.prices.find(usableQuote) ?? snapshot.displayPrices?.find(usableQuote);
    function usableQuote(price: ProtocolSnapshot["prices"][number]) {
      return price.asset === holding.asset && price.fresh && Number.isFinite(price.price) && price.price > 0;
    }
    return { ...holding, valueUsd: quote ? holding.amount * quote.price : null };
  });
  const estimate = holdings.reduce<number | null>((total, holding) =>
    total === null || holding.valueUsd === null ? null : total + holding.valueUsd, 0);
  return { holdings, totalUsd: vaultValue ?? estimate, estimated: vaultValue == null && holdings.length > 0 && estimate !== null };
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
