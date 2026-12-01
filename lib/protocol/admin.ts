export const adminActions = {
  "lending-pool": ["pause_operation", "unpause_operation", "set_vault", "set_oracle"],
  "collateral-vault": ["pause_operation", "unpause_operation", "add_supported_asset", "set_asset_config", "remove_supported_asset"],
  "oracle-adapter": ["set_price", "set_price_sources", "set_provider", "set_asset_feed", "add_authorized_feeder", "remove_authorized_feeder", "set_staleness_threshold", "pause", "unpause"],
  "liquidation-engine": ["set_pool", "set_vault", "set_oracle"],
} as const;
export type AdminContract = keyof typeof adminActions;
export function supportsAdminAction(contract: AdminContract, method: string) {
  return (adminActions[contract] as readonly string[]).includes(method);
}
