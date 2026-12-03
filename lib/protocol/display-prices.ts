import type { PriceData, ProtocolSnapshot } from "./types";

export function validDisplayPrice(price: PriceData, now = Date.now() / 1000) {
  return Number.isFinite(price.price) && price.price > 0 &&
    Number.isFinite(price.timestamp) && price.timestamp > 0 && price.timestamp <= now;
}

export function collateralQuote(snapshot: ProtocolSnapshot, asset: string) {
  const live = snapshot.prices.find(price => price.asset === asset && price.fresh && validDisplayPrice(price));
  if (live) return { price: live, cached: false };
  const candidates = [...snapshot.prices, ...(snapshot.displayPrices ?? [])]
    .filter(price => price.asset === asset && validDisplayPrice(price))
    .sort((a, b) => b.timestamp - a.timestamp);
  return candidates[0] ? { price: candidates[0], cached: true } : undefined;
}
