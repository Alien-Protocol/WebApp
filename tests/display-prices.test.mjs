import assert from 'node:assert/strict';
import { test } from 'node:test';
import { collateralQuote } from '../lib/protocol/display-prices.ts';

test('fresh, stale and unavailable observations remain distinct', () => {
  const stale = { asset: 'cetes', price: 0.062, timestamp: 100, fresh: false };
  const state = { prices: [], displayPrices: [stale] };
  assert.deepEqual(collateralQuote(state, 'cetes'), { price: stale, cached: true });
  assert.equal(collateralQuote(state, 'ustry'), undefined);
  const fresh = { ...stale, timestamp: 200, fresh: true };
  state.prices.push(fresh);
  assert.deepEqual(collateralQuote(state, 'cetes'), { price: fresh, cached: false });
  assert.equal(collateralQuote({ prices: [], displayPrices: [] }, 'cetes'), undefined);
});
