# Stellar Testnet oracle

The deployed oracle uses the version 2 bindings in `lib/stellar/server/oracle-v2.json`. CETES uses RedStone. USDC and EURC use Reflector. EURC is listed for pricing only. USTRY has no verified feed.

The state API reads `get_price` for fresh quotes. When a fresh quote is unavailable, it checks `get_display_price` for a historical observation. Both quotes use the configured oracle decimals and the provider observation timestamp in Unix seconds. Historical observations are for display only.

Run `npm run oracle:check` against the running app to inspect provider registrations, sources and fresh price availability. An unavailable feed results in a nonzero exit status.
