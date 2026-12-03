# Alien Protocol

The Next.js app serves the Stellar lending frontend and Soroban contract API from one process. From the project root, use Node.js 22.13+ and Bun.

```sh
bun install --frozen-lockfile
cp -n .env.example .env
bun run dev
```

Open `/app` for the dashboard. The example environment uses the supplied Stellar testnet deployment. Set the five contract ID variables, RPC URL, network passphrase, wallet network and explorer URL together when changing deployments. The optional deployment factory needs its own contract ID. The dashboard discovers supported collateral from the vault’s persistent `SupportedAssets` registry, including tokens with no open positions. `COLLATERAL_ASSET_IDS` can supply additional token IDs. It also discovers collateral from vault positions and reads the lending token from the pool. Lending and borrowing follow the token configured by the pool (including USDC or EURC), with token-specific balances, precision, and oracle prices. The current deployment configuration supports one lending pool; offering both tokens concurrently requires separate pool configuration and routing.

The connected wallet signs vault deposits and withdrawals, liquidity supplies and withdrawals, borrows and repayments. Next.js prepares each transaction, submits the signed envelope, and polls Stellar RPC for confirmation. With `DATABASE_URL` configured, Activity loads durable wallet history from Neon PostgreSQL across sessions and devices. It records transactions submitted through this API and reconciles pending transactions on later visits. Set `NEXT_PUBLIC_DATA_SOURCE=mock` for a local demo.

## Contract routes

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/health` | Application health |
| GET | `/api/v1/contracts` | Contract IDs, method paths and argument schemas |
| GET | `/api/v1/state?user=G…` | Dashboard snapshot with wallet balances, debt, supply and saved activity |
| GET | `/api/v1/activity?user=G…&cursor=…` | Saved wallet history, 50 records per page; use returned `historyCursor` for older records |
| GET | `/api/v1/accounts/:address/lending` | Raw debt and supply |
| GET | `/api/v1/accounts/:address/position` | Vault position and raw debt |
| POST | `/api/v1/contracts/:contract/:method/read` | Simulate a read with `{"args":{...}}` |
| POST | `/api/v1/contracts/:contract/:method/prepare` | Prepare an unsigned transaction with `{"source":"G…","args":{...}}` |
| POST | `/api/v1/transactions` | Submit `{"signedXdr":"..."}` |
| GET | `/api/v1/transactions/:hash` | Retrieve confirmation status and result XDR |

The server uses the XDR specifications extracted from the five supplied Caatinga bindings. Contract endpoints accept decimal strings in raw units for 64-bit and 128-bit integers, base64 for bytes, and base64 ScVal XDR for untyped Soroban values. Dashboard responses convert raw balances to display units. The wallet flow supports a single source signer. Prepared transactions that require additional Soroban authorizers expose them in `requiredAuthSigners`.

Run `bun test` for contract route tests, `bun run typecheck` for TypeScript, or `bun run build` for a production build.

Dashboard and market prices come from the deployed oracle adapter's `get_price` and `is_price_fresh` methods for every configured asset, including USDC. Prices use each asset's configured oracle decimal scale and show the oracle's freshness status. An asset without an oracle price displays an unavailable price.

Asset logos use the installed Web3 Icons library for common crypto assets and stablecoins. For RWAs or other tokens missing from that library, set `ASSET_COINGECKO_IDS` to a JSON object mapping each Stellar token contract ID to its CoinGecko coin ID, or set `ASSET_LOGO_URLS` to map a contract ID to an issuer-hosted HTTPS image. The server caches CoinGecko results for a day. Logo mappings use contract IDs so two assets with the same symbol can have different logos. If no logo is available, the app shows its existing custom icon or the token initials.

## Neon PostgreSQL storage and cache

Set the server-only `DATABASE_URL` to your Neon connection string and run:

```sh
npm run db:migrate
npm run db:check
bun scripts/db-verify.ts
```

The migration is additive and repeatable. Verification uses an isolated random namespace and removes its own records afterward. No private keys, signatures, or wallet authentication tokens are stored.

- `alien_wallets`: public wallet addresses and first/last observation timestamps. An observed address is not proof of wallet ownership or a login session.
- `alien_transactions`: accepted transaction hashes, source wallet, contract method, exact raw arguments, pending/confirmed/failed status and timestamps. Successful and failed statuses are verified from Stellar RPC envelopes. Retries cannot duplicate a transaction or downgrade a final status.
- `alien_assets`: token display metadata, so saved activity remains readable without live balance queries.
- `alien_cache`: JSON values with expiry times. Public pool/price snapshots expire after 8 seconds, wallet snapshots after 4 seconds, and token metadata after 5 minutes. PostgreSQL handles this caching role; Redis is not required.
- `alien_scopes`: deployment-specific cache generations. Networks and contract deployments have separate namespaces. Confirmed writes advance the generation so older requests cannot repopulate the current cache. Expired cache rows are cleaned in bounded batches during active use.

The chain remains authoritative. Transaction preparation and submission always go through Stellar; expired database snapshots are never served as current balances. If PostgreSQL is unavailable, live reads can continue and a toast reports unavailable history storage. If Stellar reads fail, the client separately requests saved activity. The Activity page supports loading older records.

History begins with transactions recorded through this API after storage is enabled. There is no automatic backfill of older chain history or transactions sent through other applications. Pending records are checked while the wallet is viewed; there is no background indexer, and transactions that fall outside the RPC retention window may need an archival source to resolve. Changes made outside this app become visible after the cache TTL expires.

Run deterministic tests without a database connection using `DATABASE_URL= bun test`. The live database verification above checks expiry, cache invalidation, deployment/wallet isolation, exact amount storage, pagination and durable reads.
