"use client";

import { HealthFactorGauge } from "@/components/app/HealthFactorGauge";
import { GlassCard, MetricCard } from "@/components/app/MetricCard";
import { AssetIcon } from "@/components/app/AssetIcon";
import { ConnectWalletButton } from "@/components/app/ConnectWalletButton";
import { EmptyState } from "@/components/app/EmptyState";
import { UtilizationBar } from "@/components/app/UtilizationBar";
import { PageHeader } from "@/components/app/PageHeader";
import { Button } from "@/components/ui/button";
import { useWallet } from "@/context/WalletContext";
import { useProtocolState } from "@/hooks/useProtocol";
import { formatAmount, formatUsd } from "@/lib/format";
import { RelativeTime } from "@/components/app/RelativeTime";
import { ADDRESSES } from "@/lib/protocol/constants";
import { borrowLimitRemaining } from "@/lib/protocol/math";
import { collateralDisplay, derivePosition } from "@/lib/protocol/selectors";
import Link from "next/link";
import type { ReactNode } from "react";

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
      <PageHeader
        kicker="Portfolio"
        title="Your position"
        description="Deposit RWA collateral, borrow USDC, or earn by supplying liquidity."
      />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        <MetricCard
          label="Collateral value"
          value={isConnected ? collateralUsd == null ? "Unavailable" : formatUsd(collateralUsd) : "—"}
          hint={isConnected && collateralUsd == null ? "Price unavailable for posted collateral" : collateral.estimated ? "Estimated from token prices" : "Based on latest prices"}
        />
        <MetricCard
          label="Total debt"
          value={isConnected ? `${formatAmount(debt?.total ?? 0)} USDC` : "—"}
          hint="Principal + interest"
        />
        <GlassCard>
          {isConnected ? (
            health != null ? <HealthFactorGauge hf={health} /> : <p>Health factor unavailable</p>
          ) : (
            <>
              <p className="font-raj text-[11px] font-semibold uppercase tracking-[0.18em] text-white/45">
                Health factor
              </p>
              <p className="mt-2 text-xl text-white/30">Connect wallet</p>
            </>
          )}
        </GlassCard>
        <MetricCard
          label="Borrow available"
          value={isConnected ? limit == null ? "Unavailable" : formatUsd(limit) : "—"}
          hint={isConnected && limit == null ? (state.borrowUnavailableReason?.[user] ?? "Pool could not quote this position") : "Against your vault"}
        />
        <MetricCard
          label="Your supply"
          value={isConnected ? formatUsd(supply) : "—"}
          hint="USDC earning yield"
        />
        <GlassCard>
          <UtilizationBar pool={state.pool} />
          <p className="mt-3 text-xs text-white/40">
            Borrow APR {(state.pool.interestRateBps / 100).toFixed(2)}%
          </p>
        </GlassCard>
      </div>

      <GlassCard>
        <h2 className="font-orbitron text-base tracking-wide">Assets</h2>
        <table className="mt-4 w-full text-sm">
          <thead className="text-white/50"><tr>
            <th scope="col" className="pb-2 text-left">Asset</th>
            <th scope="col" className="pb-2 text-right">Wallet balance</th>
            <th scope="col" className="pb-2 text-right">Price</th>
          </tr></thead>
          <tbody>{state.assets.map(asset => {
            const price = state.displayPrices?.find(p => p.asset === asset.asset) ?? state.prices.find(p => p.asset === asset.asset);
            const balance = state.wallets[user]?.[asset.symbol];
            return <tr key={asset.asset} className="border-t border-white/10">
              <th scope="row" className="py-3 text-left">
                <span className="inline-flex items-center gap-2"><AssetIcon symbol={asset.symbol} asset={asset.asset} size={24} />{asset.symbol}</span>
              </th>
              <td className="text-right tabular-nums">{!isConnected ? "Connect wallet" :
                balance == null ? "Unavailable" : formatAmount(balance)}</td>
              <td className="text-right tabular-nums">{price ? <>{formatUsd(price.price)}
                <span className="block text-xs text-white/50">{price.offChain ? `${price.source} · Off-chain` : price.fresh ? "Updated" : "Stale"} · <RelativeTime at={price.timestamp} /></span>
              </> : "Price unavailable"}</td>
            </tr>;
          })}</tbody>
        </table>
      </GlassCard>

      {!isConnected ? (
        <EmptyState
          title="Connect your wallet"
          body="Connect to view collateral, debt, and supply — then deposit, lend, or borrow."
          action={<ConnectWalletButton />}
        />
      ) : (
        <>
          <div className="flex flex-wrap gap-2">
            <Button asChild>
              <Link href="/app/vault">Manage vault</Link>
            </Button>
            <Button asChild variant="outline">
              <Link href="/app/borrow">Borrow / repay</Link>
            </Button>
            <Button asChild variant="outline">
              <Link href="/app/lend">Lend USDC</Link>
            </Button>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <GlassCard>
              <h2 className="font-orbitron text-base tracking-wide">
                Collateral
              </h2>
              {pos.collateral.length ? (
                <div className="mt-4 overflow-x-auto">
                  <table className="w-full min-w-[22rem] text-left text-sm">
                    <thead className="font-raj text-[11px] uppercase tracking-wider text-white/40">
                      <tr>
                        <th className="pb-2">Asset</th>
                        <th className="pb-2 text-right">Amount</th>
                        <th className="pb-2 text-right">Value</th>
                      </tr>
                    </thead>
                    <tbody>
                      {collateral.holdings.map((c) => (
                        <tr key={c.symbol} className="border-t border-white/8">
                          <td className="py-2">
                            <span className="inline-flex items-center gap-2">
                              <AssetIcon symbol={c.symbol} asset={c.asset} size={28} />
                              {c.symbol}
                            </span>
                          </td>
                          <td className="py-2 text-right tabular-nums">
                            {formatAmount(c.amount)}
                          </td>
                          <td className="py-2 text-right tabular-nums">
                            {c.valueUsd != null ? formatUsd(c.valueUsd) : "—"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="mt-4 text-sm text-white/45">
                  No collateral yet. Deposit RWAs in the vault.
                </p>
              )}
            </GlassCard>

            <GlassCard>
              <h2 className="font-orbitron text-base tracking-wide">Debt</h2>
              <dl className="mt-4 space-y-2 text-sm">
                <DebtRow k="Principal" v={formatUsd(debt?.principal ?? 0)} />
                <DebtRow
                  k="Interest"
                  v={formatUsd(debt?.accruedInterest ?? 0)}
                />
                <DebtRow k="APR" v={`${(state.pool.interestRateBps / 100).toFixed(2)}%`} />
                <DebtRow k="Total owed" v={formatUsd(debt?.total ?? 0)} />
              </dl>
            </GlassCard>
          </div>

          {events.length ? (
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
        </>
      )}
    </div>
  );
}

function DebtRow({ k, v }: { k: string; v: ReactNode }) {
  return (
    <div className="flex justify-between gap-4">
      <dt className="text-white/45">{k}</dt>
      <dd className="tabular-nums text-white">{v}</dd>
    </div>
  );
}
