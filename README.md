# Alien Protocol

The Next.js app serves the Stellar lending frontend and Soroban contract API from one process. From the project root, use Node.js 22.13+ and Bun.

```sh
bun install --frozen-lockfile
cp -n .env.example .env
bun run dev
```

Open `/app` for the dashboard. The example environment uses the supplied Stellar testnet deployment. Set the five contract ID variables, RPC URL, network passphrase, wallet network and explorer URL together when changing deployments. The optional deployment factory needs its own contract ID. Use `COLLATERAL_ASSET_IDS` for supported tokens that have no open positions yet. The dashboard also discovers collateral from vault positions and reads the lending token from the pool. The existing lending screens expect a USDC pool.

The connected wallet signs vault deposits and withdrawals, liquidity supplies and withdrawals, borrows and repayments. Next.js prepares each transaction, submits the signed envelope, and polls Stellar RPC for confirmation. Recent activity shows transactions confirmed during the current wallet session. Set `NEXT_PUBLIC_DATA_SOURCE=mock` for a local demo.

## Contract routes

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/health` | Application health |
| GET | `/api/v1/contracts` | Contract IDs, method paths and argument schemas |
| GET | `/api/v1/state?user=G…` | Dashboard snapshot with optional wallet balances, debt and supply |
| GET | `/api/v1/accounts/:address/lending` | Raw debt and supply |
| GET | `/api/v1/accounts/:address/position` | Vault position and raw debt |
| POST | `/api/v1/contracts/:contract/:method/read` | Simulate a read with `{"args":{...}}` |
| POST | `/api/v1/contracts/:contract/:method/prepare` | Prepare an unsigned transaction with `{"source":"G…","args":{...}}` |
| POST | `/api/v1/transactions` | Submit `{"signedXdr":"..."}` |
| GET | `/api/v1/transactions/:hash` | Retrieve confirmation status and result XDR |

The server uses the XDR specifications extracted from the five supplied Caatinga bindings. Contract endpoints accept decimal strings in raw units for 64-bit and 128-bit integers, base64 for bytes, and base64 ScVal XDR for untyped Soroban values. Dashboard responses convert raw balances to display units. The wallet flow supports a single source signer. Prepared transactions that require additional Soroban authorizers expose them in `requiredAuthSigners`.

Run `bun test` for contract route tests, `bun run typecheck` for TypeScript, or `bun run build` for a production build.

Display prices use RedStone's published `redstone-api` package. The requested `@redstone-finance/api-client` name returned npm 404. Missing, stale or failed RedStone quotes fall back to the deployment's Reflector provider using its USD SEP-40 feed. Dashboard and market quotes identify their source and off-chain status. Contract risk metrics continue to use the on-chain oracle. A token without a fresh quote from either provider displays its existing oracle status.

Asset logos use the installed Web3 Icons library for common crypto assets and stablecoins. For RWAs or other tokens missing from that library, set `ASSET_COINGECKO_IDS` to a JSON object mapping each Stellar token contract ID to its CoinGecko coin ID, or set `ASSET_LOGO_URLS` to map a contract ID to an issuer-hosted HTTPS image. The server caches CoinGecko results for a day. Logo mappings use contract IDs so two assets with the same symbol can have different logos. If no logo is available, the app shows its existing custom icon or the token initials.
