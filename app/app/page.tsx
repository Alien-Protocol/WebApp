"use client";

import { ToastNotice } from "@/components/app/ToastNotice";
import { HealthFactorGauge } from "@/components/app/HealthFactorGauge";
import { GlassCard, MetricCard } from "@/components/app/MetricCard";
import { AssetIcon } from "@/components/app/AssetIcon";
import { ConnectWalletButton } from "@/components/app/ConnectWalletButton";
import { EmptyState } from "@/components/app/EmptyState";
import { UtilizationBar } from "@/components/app/UtilizationBar";
import { PageHeader } from "@/components/app/PageHeader";
import { useWallet } from "@/context/WalletContext";
import { useProtocolState } from "@/hooks/useProtocol";
import { formatAmount, formatUsd } from "@/lib/format";
import { RelativeTime } from "@/components/app/RelativeTime";
import { ADDRESSES } from "@/lib/protocol/constants";
import { borrowLimitRemaining } from "@/lib/protocol/math";
import { collateralDisplay, derivePosition } from "@/lib/protocol/selectors";

export default function DashboardPage() {
  const { isConnected, address } = useWallet();
  const state = useProtocolState();
  const user = address ?? ADDRESSES.you;
  const pos = derivePosition(user, state);
  const debt = state.debts[user];
  const supply = state.supplies[user] ?? 0;
  const limit = state.borrowAvailable ? state.borrowAvailable[user] : borrowLimitRemaining(
    pos.collateral,
    state.assets,
    debt?.total ?? 0,
  );
  const priced = pos.collateral.every(c => state.prices.some(p => p.symbol === c.symbol));
  const risk = state.vaultRisk?.[user];
  const collateral = collateralDisplay(pos, state);
  const collateralUsd = collateral.totalUsd;
  const health = risk ? risk.healthFactor : priced || !state.debts[user]?.total ? pos.healthFactor : null;
  const events = state.events.filter((e) => !e.user || e.user === user);

  return (
    <div className="space-y-6">
      <ToastNotice message={isConnected && collateralUsd == null && "Price unavailable for your collateral"} />
      <ToastNotice message={isConnected && limit == null && (state.borrowUnavailableReason?.[user] ?? "Pool could not quote this position")} />
      <PageHeader
        kicker="Portfolio"
        title="Your position"
        description="Deposit RWA collateral, borrow USDC, or earn by supplying liquidity."
      />

      <div className="grid gap-3 xl:grid-cols-3">
        <div className="position-summary grid auto-rows-fr gap-3 sm:grid-cols-2 xl:col-span-2">
          <MetricCard
            label={isConnected && collateral.estimated ? "Estimated collateral value" : "Collateral value"}
            value={isConnected ? collateralUsd == null ? "—" : formatUsd(collateralUsd) : "—"}
          />
          <MetricCard
            label="Total debt"
            value={isConnected ? `${formatAmount(debt?.total ?? 0)} USDC` : "—"}
          />
          <MetricCard
            label="Borrow available"
            value={isConnected ? limit == null ? "—" : formatUsd(limit) : "—"}
          />
          <MetricCard
            label="Your supply"
            value={isConnected ? formatUsd(supply) : "—"}
          />
        </div>
        <GlassCard className="space-y-4">
          {isConnected ? (
            health != null ? <HealthFactorGauge hf={health} size={80} /> : <><span>—</span><ToastNotice message="Health factor unavailable" /></>
          ) : (
            <>
              <p className="font-raj text-[11px] font-semibold uppercase tracking-[0.18em] text-white/45">
                Health factor
              </p>
              <p className="mt-2 text-xl text-white/30">Connect wallet</p>
            </>
          )}
          <div className="border-t border-white/15 pt-4">
            <UtilizationBar pool={state.pool} />
            <p className="mt-3 text-xs text-white/40">
              Borrow APR {(state.pool.interestRateBps / 100).toFixed(2)}%
            </p>
          </div>
        </GlassCard>
      </div>

      <GlassCard>
        <h2 className="font-orbitron text-base tracking-wide">Your collateral</h2>
        <div className="mt-4 overflow-x-auto"><table className="mobile-records w-full min-w-[440px] text-sm">
          <thead className="text-white/50"><tr>
            <th scope="col" className="pb-2 text-left">Asset</th>
            <th scope="col" className="pb-2 text-right">Deposited amount</th>
            <th scope="col" className="pb-2 text-right">Unit price</th>
            <th scope="col" className="pb-2 text-right">Value</th>
          </tr></thead>
          <tbody>{!isConnected || !collateral.holdings.length ? (
            <tr><td colSpan={4} className="py-4 text-white/55">{isConnected ? "No collateral deposited." : "Connect your wallet to view collateral."}</td></tr>
          ) : collateral.holdings.map(asset => {
            const price = state.prices.find(p => p.asset === asset.asset);
            return <tr key={asset.asset} className="border-t border-white/10">
              <th scope="row" data-label="Asset" className="py-3 text-left">
                <span className="inline-flex items-center gap-2"><AssetIcon symbol={asset.symbol} asset={asset.asset} size={24} />{asset.symbol}</span>
              </th>
              <td data-label="Deposited" className="text-right tabular-nums">{formatAmount(asset.amount)}</td>
              <td data-label="Unit price" className="text-right tabular-nums">{price ? <>{price.price.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 8 })}
                <span className="block text-xs text-white/50">{price.fresh ? "Updated" : "Stale"} · <RelativeTime at={price.timestamp} /></span>
              </> : "—"}</td>
              <td data-label="Value" className="text-right tabular-nums">{asset.valueUsd == null ? "—" : formatUsd(asset.valueUsd)}</td>
            </tr>;
          })}</tbody>
        </table></div>
      </GlassCard>

      {!isConnected ? (
        <EmptyState
          title="Connect your wallet"
          body="Connect to view collateral, debt, and supply — then deposit, lend, or borrow."
          action={<ConnectWalletButton />}
        />
      ) : events.length ? (
        <GlassCard>
          <h2 className="font-orbitron text-base tracking-wide">
            Recent activity
          </h2>
          <ul className="mt-4 divide-y divide-white/8 text-sm">
            {events.slice(0, 5).map((e) => (
              <li
                key={e.id}
                className="flex flex-wrap items-center justify-between gap-2 py-2.5"
              >
                <span className="text-white/85">{e.type}</span>
                <span className="text-white/45">
                  {e.asset ?? e.note ?? "—"}{" "}
                  {e.amount != null ? formatAmount(e.amount) : ""}
                </span>
                <span className="text-xs text-white/35">
                  <RelativeTime at={e.at} />
                </span>
              </li>
            ))}
          </ul>
        </GlassCard>
      ) : null}
    </div>
  );
}
