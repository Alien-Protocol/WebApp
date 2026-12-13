"use client";
import { useEffect, useState } from "react";
import { RefreshCw, ShoppingBag } from "lucide-react";
import { AddressChip } from "@/components/app/AddressChip";
import { AssetIcon } from "@/components/app/AssetIcon";
import { ConnectWalletButton } from "@/components/app/ConnectWalletButton";
import { EmptyState } from "@/components/app/EmptyState";
import { GlassCard, MetricCard } from "@/components/app/MetricCard";
import { PageHeader } from "@/components/app/PageHeader";
import { Button } from "@/components/ui/button";
import { useTx } from "@/context/TxContext";
import { useWallet } from "@/context/WalletContext";
import { useProtocolState } from "@/hooks/useProtocol";
import { formatAmount } from "@/lib/format";
import { protocol } from "@/lib/protocol";
import type { CollateralPurchaseQuote } from "@/lib/protocol/types";
type Listing = { user: string; quote: CollateralPurchaseQuote };
export default function MarketplacePage() {
  const state = useProtocolState();
  const { address, isConnected } = useWallet();
  const { execute } = useTx();
  const [listings, setListings] = useState<Listing[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [revision, setRevision] = useState(0);
  const [buying, setBuying] = useState(false);
  const users = JSON.stringify(Object.keys(state.holdings).sort());
  const symbol = state.pool.borrowAsset;
  const wallet = address ? state.wallets[address]?.[symbol] : undefined;
  const paused = state.pause.vault.liquidation || state.pause.pool.repay;
  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      setFailed(false);
      const results = await Promise.allSettled(
        (JSON.parse(users) as string[]).map(async (user) => ({
          user,
          quote: await protocol.marketplace.quote(user),
        })),
      );
      if (!active) return;
      setListings(
        results.flatMap((result) =>
          result.status === "fulfilled" && result.value.quote
            ? [{ user: result.value.user, quote: result.value.quote }]
            : [],
        ),
      );
      setFailed(results.some((result) => result.status === "rejected"));
      setLoading(false);
    }
    void load();
    const timer = setInterval(() => {
      void load();
    }, 30_000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [users, revision]);
  async function buy(listing: Listing) {
    if (!address || buying) return;
    setBuying(true);
    try {
      await execute(
        {
          title: "Buy collateral",
          detail:
            "Repay this position’s debt to receive collateral directly in your wallet. The contract determines the token mix and final amounts at settlement.",
          review: [
            { label: "Borrower", value: listing.user },
            { label: "Maximum payment", value: `${listing.quote.payment} ${symbol}` },
            { label: "Quoted bonus", value: `${listing.quote.bonus} ${symbol} equivalent` },
          ],
        },
        () => protocol.marketplace.buy(address, listing.user, listing.quote),
        "Collateral purchase confirmed",
      );
    } finally {
      setBuying(false);
      setRevision((value) => value + 1);
    }
  }
  return (
    <div className="space-y-6">
      <PageHeader kicker="Liquidations" title="Marketplace" />
      <div className="grid gap-4 md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <div className="grid min-w-0 gap-3">
          <MetricCard label="Available positions" value={loading ? "Checking…" : listings.length} />
          <MetricCard
            label="Your balance"
            value={wallet == null ? "—" : `${formatAmount(wallet)} ${symbol}`}
          />
        </div>
        <GlassCard className="space-y-4">
          <h2 className="font-orbitron text-sm tracking-wide">How buying works</h2>
          <p className="text-sm leading-relaxed text-white/50">
            Repay a loan in {symbol} and receive collateral plus a bonus in your wallet.
          </p>
          <p className="text-xs leading-relaxed text-white/50">
            The final amount and token mix may change before settlement.
          </p>
        </GlassCard>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 font-orbitron text-base tracking-wide">
          <ShoppingBag className="size-4" /> Available collateral
        </h2>
        <Button
          variant="outline"
          disabled={loading || buying}
          onClick={() => setRevision((value) => value + 1)}
        >
          <RefreshCw className={loading ? "size-4 animate-spin" : "size-4"} /> Refresh
        </Button>
      </div>
      {paused && (
        <p role="status" className="border border-white/25 bg-white/5 p-4 text-sm text-white/70">
          Purchases are paused.
        </p>
      )}
      {(failed || state.loadError) && listings.length > 0 && (
        <p role="alert" className="border border-white/25 bg-white/5 p-4 text-sm text-white/70">
          Some positions couldn’t load. Refresh to retry.
        </p>
      )}
      {loading ? (
        <GlassCard>
          <p role="status" className="py-8 text-center text-sm text-white/50">
            Checking available collateral…
          </p>
        </GlassCard>
      ) : listings.length === 0 ? (
        <EmptyState
          title={failed || state.loadError ? "Listings unavailable" : "No collateral available"}
          body={
            failed || state.loadError ? "Refresh to retry." : "Listings refresh every 30 seconds."
          }
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {listings.map((listing) => (
            <GlassCard key={listing.user} className="flex h-full flex-col gap-4">
              <div className="space-y-2">
                <p className="font-orbitron text-[11px] uppercase tracking-[0.2em] text-white/45">
                  Borrower position
                </p>
                <AddressChip address={listing.user} />
              </div>
              <div className="space-y-3 border-y border-white/10 py-4">
                {Object.entries(state.holdings[listing.user] ?? {})
                  .filter(([, amount]) => amount > 0)
                  .map(([assetSymbol, amount]) => (
                    <div key={assetSymbol} className="flex items-center gap-3">
                      <AssetIcon
                        symbol={assetSymbol}
                        asset={state.assets.find((asset) => asset.symbol === assetSymbol)?.asset}
                        size={28}
                      />
                      <span className="text-sm">{assetSymbol}</span>
                      <span className="ml-auto text-sm tabular-nums text-white/65">
                        {formatAmount(amount)}
                      </span>
                    </div>
                  ))}
                <p className="text-xs text-white/40">
                  Total holdings shown. You may receive only a portion.
                </p>
              </div>
              <dl className="space-y-2 text-sm">
                <div className="flex justify-between gap-3">
                  <dt className="text-white/50">Maximum payment</dt>
                  <dd className="tabular-nums">
                    {formatAmount(listing.quote.payment)} {symbol}
                  </dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-white/50">Quoted bonus value</dt>
                  <dd className="tabular-nums">
                    {formatAmount(listing.quote.bonus)} {symbol}
                  </dd>
                </div>
              </dl>
              <div className="mt-auto pt-2">
                {!isConnected ? (
                  <ConnectWalletButton />
                ) : (
                  <Button
                    className="w-full"
                    disabled={
                      buying ||
                      paused ||
                      !!state.loadError ||
                      wallet == null ||
                      wallet < listing.quote.payment
                    }
                    onClick={() => void buy(listing)}
                  >
                    {buying
                      ? "Purchase in progress…"
                      : paused
                        ? "Purchases paused"
                        : wallet == null
                          ? "Balance unavailable"
                          : wallet < listing.quote.payment
                            ? `Insufficient ${symbol}`
                            : "Buy collateral"}
                  </Button>
                )}
              </div>
            </GlassCard>
          ))}
        </div>
      )}
    </div>
  );
}
