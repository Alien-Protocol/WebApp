// Read-only checks against the running app; never signs or submits a transaction.
const base = process.env.APP_URL || 'http://localhost:3000';
async function get(path, args) {
  const response = await fetch(new URL('/api/v1/' + path, base), {
    method: args ? 'POST' : 'GET',
    headers: args ? { 'Content-Type': 'application/json' } : undefined,
    body: args ? JSON.stringify({ args }) : undefined,
    signal: AbortSignal.timeout(30000),
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || `HTTP ${response.status}`);
  return data;
}
try {
  const state = await get('state');
  const providers = await get('contracts/oracle-adapter/get_providers/read', {});
  console.log('Registered providers:', JSON.stringify(providers.result));
  console.log('Maximum price age (seconds):', state.stalenessThresholdSec);
  const checks = await Promise.all(state.assets.map(async asset => {
    try {
      const [price, sources] = await Promise.all([
        get('contracts/oracle-adapter/get_price/read', { asset: asset.asset }),
        get('contracts/oracle-adapter/get_price_sources/read', { asset: asset.asset }),
      ]);
      const fresh = price.result && (await get('contracts/oracle-adapter/is_price_fresh/read', { asset: asset.asset })).result;
      return { asset: asset.symbol, contract: asset.asset,
        status: !price.result ? 'NO_USABLE_PRICE' : fresh ? 'OK' : 'STALE',
        priceRaw: price.result?.price, decimals: asset.oraclePriceDecimals,
        sources: sources.result,
        action: !price.result ? 'Verify feed coverage, provider addresses and publisher updates. Registering a source does not create a feed.' : fresh ? undefined : 'Refresh the provider observation; a recent write cannot make an old observation fresh.' };
    } catch (error) { return { asset: asset.symbol, status: 'READ_FAILED', error: error.message }; }
  }));
  console.log(JSON.stringify(checks, null, 2));
  if (checks.some(check => check.status !== 'OK')) process.exitCode = 1;
} catch (error) { console.error(error.message); process.exitCode = 1; }
