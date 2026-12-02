# Admin action coverage

Audited against the app’s `lib/stellar/server/specifications.json` (104 public functions) and the local sibling `Alien-Protocol/contracts` Rust source. This is a source/binding audit, not a verification that deployed WASM matches the local source. The on-chain simulation and wallet authorization remain authoritative.

The management panel exposes 35 actions across four initialized contracts:

| Contract | Actions |
| --- | --- |
| Lending pool (5) | pause_operation, unpause_operation, set_vault, set_oracle, set_admin |
| Collateral vault (13) | pause_operation, unpause_operation, add_supported_asset, set_asset_config, remove_supported_asset, set_admin, set_oracle, set_lending_pool, set_liquidation_engine, upgrade, finalize_upgrade, migrate, migrate_position_index |
| Oracle (13) | set_price, set_price_sources, set_provider, set_asset_feed, add_authorized_feeder, remove_authorized_feeder, set_staleness_threshold, pause, unpause, set_admin, set_rwa_feed, set_redstone_config, write_prices |
| Liquidation engine (4) | set_pool, set_vault, set_oracle, set_admin |

`finalize_upgrade` and `migrate_position_index` are permissionless maintenance operations included for admins’ convenience. `set_price` and `write_prices` also accept authorized feeders on-chain; this panel lists contracts owned by the connected admin.

All other public functions were classified as follows:

- Reads and quotes: no state-setting transaction. Includes `get_*`, `is_*`, `read_prices`, `can_originate`, `health_factor_for_debt`, `calculate_limit`, `calculate_bonus`, `calculate_partial_repayment`. Oracle `get_prices` validates a supplied payload through simulation.
- User operations: deposit, withdraw, supply, borrow, repay, repay_for, withdraw_liquidity, liquidate. These require the user's/payer's/liquidator's authorization, not an admin privilege. `accrue_interest` is public accounting maintenance.
- Contract-only operations: seize_collateral and seize_batch require the configured liquidation engine, not the admin wallet.
- Bootstrap: four `initialize` methods require the constructor-bound administrator and only work once. They are not settings for an initialized contract. The factory `deploy` is an explicitly separate deployment operation with salt, WASM hash and constructor arguments, and has no stored admin role/getter. These remain available through the contract API rather than the management panel.
- Constructors are not ordinary callable management methods.

There is no post-initialization interest-rate setter or borrow-token setter in the current pool binding; the UI does not invent them.

## Complex input controls

- Asset config: separate numeric fields with basis-point and decimal help.
- Price sources: ordered repeatable rows and nested provider/feed dropdowns. MultiFeed takes a name and decimals; Stellar takes an address; Other takes a symbol.
- RWA feed: separate RedStone and Reflector selectors.
- RedStone signers: repeatable hex/base64 byte fields with exact 20-byte, uniqueness and threshold validation.
- Signed payload: multiline hex/base64 input plus repeatable feed IDs.
- WASM hash: hex/base64 input validated as exactly 32 bytes; it references already-uploaded code.

Inputs are converted to the existing API schema, with large integers preserved as decimal strings. Validation errors are toast notifications. Every action retains the transaction review and explicit wallet-signing step.
