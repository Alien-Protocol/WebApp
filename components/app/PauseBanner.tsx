"use client";

import { ToastNotice } from "@/components/app/ToastNotice";
import { useProtocolState } from "@/hooks/useProtocol";

export function PauseBanner() {
  const { pause } = useProtocolState();
  const vault = Object.entries(pause.vault)
    .filter(([, v]) => v)
    .map(([k]) => k);
  const pool = Object.entries(pause.pool)
    .filter(([, v]) => v)
    .map(([k]) => k);
  return <ToastNotice message={vault.length || pool.length
    ? `Protocol paused. ${vault.length ? `Vault: ${vault.join(", ")}. ` : ""}${pool.length ? `Pool: ${pool.join(", ")}.` : ""}`
    : null} />;
}

export function StaleOracleBanner() {
  const { prices, oraclePaused } = useProtocolState();
  const stale = prices.filter((p) => !p.fresh);
  return <ToastNotice message={stale.length || oraclePaused
    ? `${oraclePaused ? "Price updates paused. " : ""}${stale.length ? `Stale feeds: ${stale.map(p => p.symbol).join(", ")}. Borrow against those assets is blocked.` : ""}`
    : null} />;
}
