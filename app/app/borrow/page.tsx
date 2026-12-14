"use client";

import { ToastNotice } from "@/components/app/ToastNotice";
import { AmountInput } from "@/components/app/AmountInput";
import { ConnectWalletButton } from "@/components/app/ConnectWalletButton";
import { EmptyState } from "@/components/app/EmptyState";
import { GlassCard, MetricCard } from "@/components/app/MetricCard";
import { PreviewPanel, hfText } from "@/components/app/PreviewPanel";
import { PageHeader } from "@/components/app/PageHeader";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useTx } from "@/context/TxContext";
import { useWallet } from "@/context/WalletContext";
import { useProtocolState } from "@/hooks/useProtocol";
import { appConfig } from "@/lib/config";
import { formatAmount, parseAmount } from "@/lib/format";
import { ADDRESSES } from "@/lib/protocol/constants";
import {
  borrowLimitRemaining,
  ltvPct,
  previewHfAfterBorrow,
  previewHfAfterRepay,
  priceOf,
  splitRepay,
  weightedLiqUsd,
} from "@/lib/protocol/math";
import { derivePosition } from "@/lib/protocol/selectors";
import { pool } from "@/lib/protocol";
import { leavesDust, repayMax } from "@/lib/protocol/repayment";
import { useState } from "react";

export default function BorrowPage() {
  const { isConnected, address } = useWallet();
  const state = useProtocolState();
  const { execute } = useTx();
  const symbol = state.pool.borrowAsset;
  const token = state.assets.find(a => a.symbol === symbol);
  const tokenPrice = state.prices.find(p => p.symbol === symbol && p.fresh)?.price;
  const tokenText = (value: number) => `${formatAmount(value)} ${symbol}`;
  const user = address ?? ADDRESSES.you;
  const [amount, setAmount] = useState("");
  const n = parseAmount(amount);
  const pos = derivePosition(user, state);
  const debt = state.debts[user];
  const weighted = weightedLiqUsd(pos.collateral, state.assets);
  const borrowPaused = state.pause.pool.borrow || state.pause.vault.borrow;
  const repayPaused = state.pause.pool.repay;
  const staleForUser = pos.collateral.some((c) => {
    const p = priceOf(c.symbol, state.prices);
    return !p?.fresh;
  });
  const tokenStale = !priceOf(symbol, state.prices)?.fresh;
  const missingPrice = staleForUser || tokenStale;
  const mock = appConfig.dataSource === "mock";
  const limit = mock
    ? (tokenPrice && !missingPrice ? borrowLimitRemaining(pos.collateral, state.assets, (debt?.total ?? 0) * tokenPrice) / tokenPrice : null)
    : state.borrowAvailable?.[user];
  const borrowNotice = limit != null ? null : state.borrowUnavailableReason?.[user] ??
    (mock && missingPrice ? "Waiting for a fresh oracle price." : "Waiting for the pool to quote your borrow limit.");
  const nextBorrowHf = previewHfAfterBorrow(weighted, (debt?.total ?? 0) * (tokenPrice ?? 0), n * (tokenPrice ?? 0));
  const nextLtv = ltvPct(pos.collateralValueUsd, ((debt?.total ?? 0) + n) * (tokenPrice ?? 0));
  const risk = state.vaultRisk?.[user];
  const health = risk ? risk.healthFactor : pos.healthFactor;
  const repaySplit = debt
    ? splitRepay(Math.min(n, debt.total), debt)
    : { interestPaid: 0, principalPaid: 0 };
  const nextRepayHf = previewHfAfterRepay(weighted, (debt?.total ?? 0) * (tokenPrice ?? 0), n * (tokenPrice ?? 0));
  const tokenDecimals = token?.tokenDecimals ?? 7;
  const repayDust = leavesDust(amount, debt?.totalRaw, tokenDecimals);
  const maxRepay = repayMax(debt, state.wallets[user]?.[symbol] ?? 0, tokenDecimals);
  const repayAmount = debt && n >= debt.total && Number(maxRepay) > n ? maxRepay : amount;

  if (!isConnected) {
    return (
      <EmptyState
        title="Connect to borrow"
        body={`Borrow ${symbol} against vault collateral. Repay applies interest first, then principal.`}
        action={<ConnectWalletButton />}
      />
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        kicker="Credit"
        title="Borrow / repay"
        description={`Borrow ${symbol} against your vault collateral, or repay outstanding debt.`}
      />

      <div className="grid gap-3 sm:grid-cols-3">
        <MetricCard label="Available to borrow" value={limit == null ? "—" : tokenText(limit)}  />
        <MetricCard label="Your debt" value={`${formatAmount(debt?.total ?? 0)} ${symbol}`} />
        <MetricCard
          label="APR"
          value={`${(state.pool.interestRateBps / 100).toFixed(2)}%`}
        />
      </div>

      <Tabs defaultValue="borrow" onValueChange={() => setAmount("")}>
        <TabsList>
          <TabsTrigger value="borrow">Borrow</TabsTrigger>
          <TabsTrigger value="repay">Repay</TabsTrigger>
        </TabsList>

        <TabsContent value="borrow" className="mt-4">
          <div className="grid gap-4 lg:grid-cols-2">
            <GlassCard className="space-y-4">
              <ToastNotice message={borrowNotice} />
              <AmountInput
                symbol={symbol}
                asset={token?.asset}
                value={amount}
                onChange={setAmount}
                maxLabel="Available to borrow"
                max={limit ?? undefined}
                usdPrice={tokenPrice}
                disabled={borrowPaused || limit == null}
              />
              <PreviewPanel
                rows={[
                  { label: "Health factor", before: health == null ? "—" : hfText(health), after: state.vaultRisk || missingPrice ? "—" : hfText(nextBorrowHf) },
                  {
                    label: "Debt vs. collateral",
                    before: missingPrice ? "—" : `${ltvPct(pos.collateralValueUsd, (debt?.total ?? 0) * (tokenPrice ?? 0)).toFixed(1)}%`,
                    after: missingPrice ? "—" : `${nextLtv.toFixed(1)}%`,
                  },
                  { label: "Debt", before: tokenText(debt?.total ?? 0), after: tokenText((debt?.total ?? 0) + n) },
                ]}
              />
              <Button
                type="button"
                disabled={borrowPaused || n <= 0 || limit == null || n > limit}
                onClick={() =>
                  execute(
                    {
                      title: "Borrow",
                      detail: `Borrow ${amount} ${symbol} against your collateral.`,
                    },
                    () => pool.borrow(user, symbol, amount),
                    `Borrowed ${amount} ${symbol}`,
                  )
                }
              >
                Borrow
              </Button>
            </GlassCard>
            <GlassCard>
              <h2 className="font-orbitron text-base tracking-wide">How it works</h2>
              <ul className="mt-3 list-disc space-y-2 pl-4 text-sm text-white/55">
                <li>Your borrow limit depends on the value of your collateral.</li>
                <li>Interest accrues continuously at a fixed APR.</li>
                <li>Keep your health factor above 1.00 to stay safe.</li>
              </ul>
            </GlassCard>
          </div>
        </TabsContent>

        <TabsContent value="repay" className="mt-4">
          <div className="grid gap-4 lg:grid-cols-2">
            <GlassCard className="space-y-4">
              <AmountInput
                symbol={symbol}
                asset={token?.asset}
                value={amount}
                onChange={setAmount}
                maxLabel="Available to repay"
                max={Number(maxRepay)}
                maxValue={maxRepay}
                usdPrice={tokenPrice}
                disabled={repayPaused}
              />
              <PreviewPanel
                rows={[
                  { label: "Health factor", before: health == null ? "—" : hfText(health), after: state.vaultRisk || missingPrice ? "—" : hfText(nextRepayHf) },
                  {
                    label: "Debt",
                    before: tokenText(debt?.total ?? 0),
                    after: tokenText(Math.max(0, (debt?.total ?? 0) - n)),
                  },
                ]}
              />
              {n > 0 && (
                <p className="text-sm text-white/65">
                  Payment allocation: {tokenText(repaySplit.interestPaid)} interest, then {tokenText(repaySplit.principalPaid)} principal.
                </p>
              )}
              <ToastNotice message={repayDust && `That payment would leave less than 1 ${symbol} of debt. Repay less or pay the full balance.`} />
              <Button
                type="button"
                disabled={repayPaused || n <= 0 || repayDust}
                onClick={() =>
                  execute(
                    {
                      title: "Repay",
                      detail: `Repay up to ${repayAmount} ${symbol}. The contract caps payment at the debt owed.`,
                    },
                    () => pool.repay(user, repayAmount),
                    "Repayment confirmed",
                  )
                }
              >
                Repay
              </Button>
            </GlassCard>
            <GlassCard>
              <h2 className="font-orbitron text-base tracking-wide">Notes</h2>
              <p className="mt-3 text-sm text-white/75">
                Interest due <strong className="text-amber-300 tabular-nums">{tokenText(debt?.accruedInterest ?? 0)}</strong>
                {" · "}Principal <strong className="text-white tabular-nums">{tokenText(debt?.principal ?? 0)}</strong>
              </p>
              <ul className="mt-3 list-disc space-y-2 pl-4 text-sm text-white/55">
                <li>Repay in {symbol}. Each payment covers accrued interest first, then reduces your principal.</li>
                <li>Max adds room for accrued interest when your wallet balance allows. The contract only transfers the amount actually owed.</li>
              </ul>
            </GlassCard>
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}
