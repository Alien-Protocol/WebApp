export const adminActions = {
  "lending-pool": ["pause_operation", "unpause_operation", "set_vault", "set_oracle", "set_admin"],
  "collateral-vault": ["pause_operation", "unpause_operation", "add_supported_asset", "set_asset_config", "remove_supported_asset", "set_admin", "set_oracle", "set_lending_pool", "set_liquidation_engine", "upgrade", "finalize_upgrade", "migrate", "migrate_position_index"],
  "oracle-adapter": ["set_price", "set_price_sources", "set_provider", "set_asset_feed", "add_authorized_feeder", "remove_authorized_feeder", "set_staleness_threshold", "pause", "unpause", "set_admin", "set_rwa_feed", "set_redstone_config", "write_prices"],
  "liquidation-engine": ["set_pool", "set_vault", "set_oracle", "set_admin"],
} as const;
export type AdminContract = keyof typeof adminActions;
export function supportsAdminAction(contract: AdminContract, method: string) {
  return (adminActions[contract] as readonly string[]).includes(method);
}
