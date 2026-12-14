"use client";

import { AssetIcon } from "@/components/app/AssetIcon";
import { BpsBadge } from "@/components/app/BpsBadge";
import { GlassCard } from "@/components/app/MetricCard";
import { PageHeader } from "@/components/app/PageHeader";
import { RelativeTime } from "@/components/app/RelativeTime";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useProtocolState } from "@/hooks/useProtocol";
import { cn } from "@/lib/utils";
import { formatUsd } from "@/lib/format";
import { collateralQuote } from "@/lib/protocol/display-prices";
import type { AssetConfig } from "@/lib/protocol/types";
import Link from "next/link";
import { useState, type ReactNode } from "react";

export default function MarketsPage() {
  const state = useProtocolState();
  const [open, setOpen] = useState<string | null>(null);
  const selected = state.assets.find((a) => a.symbol === open);

  return (
    <div className="space-y-6">
      <PageHeader
        kicker="Assets"
        title="Markets"
        description="Supported collateral and USDC liquidity on Alien Protocol."
      />

      <GlassCard padding={false}>
        <div className="overflow-x-auto">
          <Table className="mobile-records min-w-[36rem] text-sm sm:min-w-[56rem] sm:text-base">
            <TableHeader>
              <TableRow className="border-white/10 hover:bg-transparent">
                <TableHead className="px-5 py-4 font-raj text-[13px] uppercase tracking-wider text-white/45">
                  Asset
                </TableHead>
                <TableHead className="px-3 py-4 font-raj text-[13px] uppercase tracking-wider text-white/45">
                  Price
                </TableHead>
                <TableHead className="px-3 py-4 font-raj text-[13px] uppercase tracking-wider text-white/45">
                  Borrow up to
                </TableHead>
                <TableHead className="px-3 py-4 font-raj text-[13px] uppercase tracking-wider text-white/45">
                  Liquidation at
                </TableHead>
                <TableHead className="px-3 py-4 text-right font-raj text-[13px] uppercase tracking-wider text-white/45">
                  Posted / supplied
                </TableHead>
                <TableHead className="px-5 py-4 text-right font-raj text-[13px] uppercase tracking-wider text-white/45">
                  Utilization
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {state.assets.map((a) => {
                const px = collateralQuote(state, a.asset)?.price;
                const isUsdc = a.symbol === "USDC";
                return (
                  <TableRow
                    key={a.symbol}
                    className="cursor-pointer border-white/6 hover:bg-white/[0.04]"
                    onClick={() => setOpen(a.symbol)}
                  >
                    <TableCell data-label="Asset" className="px-5 py-4">
                      <span className="inline-flex items-center gap-3">
                        <AssetIcon symbol={a.symbol} asset={a.asset} size={40} />
                        <span>
                          <span className="block text-[15px] font-semibold">
                            {a.symbol}
                          </span>
                          <span className="text-sm text-white/45">{a.name}</span>
                        </span>
                      </span>
                    </TableCell>
                    <TableCell data-label="Price" className="px-3 py-4">
                      <div className="text-[15px] tabular-nums">
                        {px ? formatUsd(px.price) : "—"}
                      </div>
                      <div className="mt-1 flex items-center gap-2 text-sm">
                        <span className="text-white/40">
                          {px ? <RelativeTime at={px.timestamp} /> : "—"}
                        </span>
                        {px ? <FreshBadge fresh={px.fresh} /> : "Price unavailable"}
                      </div>
                    </TableCell>
                    <TableCell data-label="Borrow up to" className="px-3 py-3">
                      {isUsdc || !a.supported ? (
                        <span className="text-white/35">n/a</span>
                      ) : (
                        <BpsBadge bps={a.maxLtvBps} />
                      )}
                    </TableCell>
                    <TableCell data-label="Liquidation at" className="px-3 py-4">
                      {isUsdc || !a.supported ? (
                        <span className="text-white/35">n/a</span>
                      ) : (
                        <BpsBadge bps={a.liquidationThresholdBps} />
                      )}
                    </TableCell>
                    <TableCell data-label="Deposited / supplied" className="px-3 py-4 text-right tabular-nums">
                      {isUsdc
                        ? formatUsd(state.pool.totalSupply)
                        : !px?.fresh ? "—" : formatUsd(
                            state.analytics.collateralPosted[a.symbol] ?? 0,
                          )}
                    </TableCell>
                    <TableCell data-label="Utilization" className="px-5 py-4 text-right tabular-nums">
                      {isUsdc
                        ? <span className="text-white">{(state.pool.utilizationBps / 100).toFixed(2)}%</span>
                        : "—"}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      </GlassCard>

      <AssetDrawer
        asset={selected ?? null}
        open={Boolean(selected)}
        onClose={() => setOpen(null)}
      />
    </div>
  );
}

function FreshBadge({ fresh }: { fresh: boolean }) {
  return (
    <Badge
      className={cn(
        "rounded-none px-2.5 py-0.5 font-orbitron text-[10px] font-semibold uppercase tracking-wider",
        fresh
          ? "border-white bg-white text-black hover:bg-white"
          : "border-white/40 bg-transparent text-white/50",
      )}
      variant="outline"
    >
      {fresh ? "Fresh" : "Stale price"}
    </Badge>
  );
}

function AssetDrawer({
  asset,
  open,
  onClose,
}: {
  asset: AssetConfig | null;
  open: boolean;
  onClose: () => void;
}) {
  const state = useProtocolState();
  if (!asset) return null;

  const px = collateralQuote(state, asset.asset)?.price;

  return (
    <Sheet open={open} onOpenChange={(v) => !v && onClose()}>
      <SheetContent
        side="right"
        className="w-full max-w-md p-6"
        showCloseButton={false}
      >
        <SheetHeader className="p-0 text-left">
          <div className="flex items-start justify-between">
            <div className="flex items-center gap-3">
              <AssetIcon symbol={asset.symbol} asset={asset.asset} size={44} />
              <div>
                <SheetTitle className="font-orbitron text-lg">
                  {asset.symbol}
                </SheetTitle>
                <p className="text-sm text-white/50">{asset.name}</p>
              </div>
            </div>
            <Button type="button" variant="outline" onClick={onClose}>
              Close
            </Button>
          </div>
        </SheetHeader>

        <dl className="mt-6 space-y-2 text-sm">
          <Row k="Type" v={asset.type} />
          <Row
            k="Borrow up to"
            v={
              !asset.supported || asset.symbol === "USDC"
                ? "n/a"
                : `${(asset.maxLtvBps / 100).toFixed(0)}%`
            }
          />
          <Row
            k="Liquidation threshold"
            v={
              !asset.supported || asset.symbol === "USDC"
                ? "n/a"
                : `${(asset.liquidationThresholdBps / 100).toFixed(0)}%`
            }
          />
          <Row k="Price" v={px ? formatUsd(px.price) : "Price unavailable"} />
          {px && <Row k="Observed" v={new Date(px.timestamp * 1000).toUTCString()} />}
          <Row k="Price source" v={!px ? "Unavailable" : px.fresh ? "Contract oracle · Fresh" : "Stale price"} />
        </dl>

        <div className="mt-6 flex flex-col gap-2">
          {asset.symbol !== "USDC" ? (asset.supported &&
            <Button asChild>
              <Link href="/app/vault">Use as collateral</Link>
            </Button>
          ) : (
            <>
              <Button asChild>
                <Link href="/app/lend">Supply</Link>
              </Button>
              <Button asChild variant="outline">
                <Link href="/app/borrow">Borrow</Link>
              </Button>
            </>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}

function Row({ k, v }: { k: string; v: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 border-b border-white/6 py-2">
      <dt className="text-white/45">{k}</dt>
      <dd className="text-right text-white">{v}</dd>
    </div>
  );
}
