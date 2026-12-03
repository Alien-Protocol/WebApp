"use client";

import { ToastNotice } from "@/components/app/ToastNotice";
import { AmountInput } from "@/components/app/AmountInput";
import { AssetIcon } from "@/components/app/AssetIcon";
import { EmptyState } from "@/components/app/EmptyState";
import { GlassCard } from "@/components/app/MetricCard";
import { HealthFactorGauge } from "@/components/app/HealthFactorGauge";
import { ConnectWalletButton } from "@/components/app/ConnectWalletButton";
import { PageHeader } from "@/components/app/PageHeader";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useTx } from "@/context/TxContext";
import { useWallet } from "@/context/WalletContext";
import { useProtocolState } from "@/hooks/useProtocol";
import { formatAmount, formatUsd, parseAmount } from "@/lib/format";
import { ADDRESSES } from "@/lib/protocol/constants";
import { priceOf } from "@/lib/protocol/math";
import { collateralQuote } from "@/lib/protocol/display-prices";
import { collateralDisplay, derivePosition } from "@/lib/protocol/selectors";
import { vault } from "@/lib/protocol";
import { useState, useEffect } from "react";
import { RelativeTime } from "@/components/app/RelativeTime";

export default function VaultPage() {
  const { isConnected, address } = useWallet();
  const state = useProtocolState();
  const { execute } = useTx();
  const user = address ?? ADDRESSES.you;
  const supported = state.assets.filter(
    (a) => a.supported && a.symbol !== "USDC",
  );
  const [selected, setSymbol] = useState("");
  const selectedAsset = supported.find(a => a.symbol === selected) ?? supported[0];
  const symbol = selectedAsset?.symbol ?? "";
  const [amount, setAmount] = useState("");
  const pos = derivePosition(user, state);
  const quote = collateralQuote(state, selectedAsset?.asset ?? "");
  const px = quote?.price.price;
  const n = parseAmount(amount);
  const walletBal = state.wallets[user]?.[symbol];
  const held = state.holdings[user]?.[symbol] ?? 0;
  const debt = state.debts[user]?.total ?? 0;
  const priced = pos.collateral.every(c => priceOf(c.symbol, state.prices));
  const risk = state.vaultRisk?.[user];
  const collateral = collateralDisplay(pos, state);
  const collateralUsd = collateral.totalUsd;
  const health = risk ? risk.healthFactor : priced || !state.debts[user]?.total ? pos.healthFactor : null;
  const depositPaused = state.pause.vault.deposit;
  const withdrawPaused = state.pause.vault.withdraw;

  const [tab, setTab] = useState("deposit");
  const [check, setCheck] = useState<{ key: string; safe: boolean } | null>(null);
  const key = JSON.stringify([user, symbol, amount, held, debt, tab]);
  useEffect(() => {
    if (!isConnected || tab !== "withdraw" || n <= 0 || n > held) return;
    let active = true;
    const timer = setTimeout(async () => {
      const safe = await vault.isWithdrawalSafe(user, symbol, amount).catch(() => false);
      if (active) setCheck({ key, safe });
    }, 200);
    return () => { active = false; clearTimeout(timer); };
  }, [isConnected, tab, n, held, user, symbol, amount, key, state]);
  const safe = check?.key === key && check.safe;

  if (!isConnected) {
    return (
      <EmptyState
        title="Connect to manage the vault"
        body="Deposit tokenized RWA collateral or withdraw against your position."
        action={<ConnectWalletButton />}
      />
    );
  }

  return (
    <div className="space-y-4">
      <PageHeader kicker="Collateral" title="Vault" description="Deposit collateral or withdraw from your vault." />
      <div className="grid items-stretch gap-4 lg:grid-cols-2">
        <GlassCard>
          <Tabs defaultValue="deposit" onValueChange={value => { setTab(value); setAmount(""); }} className="gap-4">
            <TabsList className="grid w-full grid-cols-2 gap-0">
              <TabsTrigger value="deposit">Deposit</TabsTrigger>
              <TabsTrigger value="withdraw">Withdraw</TabsTrigger>
            </TabsList>

            <fieldset className="min-w-0">
              <legend className="text-sm text-white/75">Collateral asset</legend>
              <div className="mt-2 flex flex-wrap gap-2">
                {supported.map((a) => (
                  <button
                    key={a.asset}
                    type="button"
                    aria-pressed={symbol === a.symbol}
                    onClick={() => { setSymbol(a.symbol); setAmount(""); }}
                    className={`border px-4 py-3 text-left transition-colors focus-visible:outline-white ${symbol === a.symbol ? "border-white/70 bg-white/15 text-white" : "border-white/20 bg-white/5 text-white/65 hover:bg-white/10"}`}
                  >
                    <span className="flex items-center gap-3">
                      <AssetIcon symbol={a.symbol} asset={a.asset} size={28} />
                      <span className="font-semibold">{a.symbol}</span>
                    </span>
                  </button>
                ))}
              </div>
              {!supported.length && <p className="mt-2 text-sm text-white/55">No supported collateral assets are available.</p>}
            </fieldset>

            <ToastNotice message={quote?.cached ? "Stale price · " + new Date(quote.price.timestamp * 1000).toUTCString() : px == null && "Price unavailable"} />
            <TabsContent value="deposit" className="mt-0 space-y-4">
              <AmountInput
                symbol={symbol}
                asset={selectedAsset?.asset}
                value={amount}
                onChange={setAmount}
                maxLabel="Balance"
                max={walletBal}
                usdPrice={px}
                disabled={depositPaused}
              />

              <Button
                className="w-full disabled:animate-none sm:w-auto sm:min-w-36"
                type="button"
                disabled={depositPaused || n <= 0 || walletBal == null || n > walletBal}
                onClick={() =>
                  execute(
                    {
                      title: "Deposit",
                      detail: `Deposit ${amount} ${symbol} into the collateral vault.`,
                    },
                    () => vault.deposit(user, symbol, amount),
                    `Deposited ${amount} ${symbol}`,
                  )
                }
              >
                Deposit
              </Button>
            </TabsContent>

            <TabsContent value="withdraw" className="mt-0 space-y-4">
              <p className="text-xs text-white/45">
                Deposited {formatAmount(held)} {symbol}
              </p>
              <AmountInput
                symbol={symbol}
                asset={selectedAsset?.asset}
                value={amount}
                onChange={setAmount}
                maxLabel="Deposited collateral"
                max={held}
                usdPrice={px}
                disabled={withdrawPaused}
              />
              <ToastNotice message={check?.key === key && !safe && n > 0 && "The vault could not approve this withdrawal at the current valuation."} />
              <Button
                className="w-full disabled:animate-none sm:w-auto sm:min-w-36"
                type="button"
                disabled={withdrawPaused || n <= 0 || n > held || !safe}
                onClick={() =>
                  execute(
                    {
                      title: "Withdraw",
                      detail: `Withdraw ${amount} ${symbol} from the collateral vault.`,
                    },
                    () => vault.withdraw(user, symbol, amount),
                    `Withdrew ${amount} ${symbol}`,
                  )
                }
              >
                Withdraw
              </Button>
            </TabsContent>
          </Tabs>
        </GlassCard>

        <GlassCard className="space-y-4">
          <h2 className="font-orbitron text-base tracking-wide">Position summary</h2>
          <ToastNotice message={collateral.cached && "Collateral estimates include stale oracle prices."} />
          {health != null ? <HealthFactorGauge hf={health} size={88} /> : <><span>—</span><ToastNotice message="Health factor unavailable" /></>}
          <p className="flex flex-wrap items-baseline justify-between gap-2 border-t border-white/15 pt-4 text-sm text-white/65">
            <span>{collateral.estimated ? "Estimated collateral" : "Collateral"}</span> <strong className="text-xl tabular-nums text-white">{collateralUsd != null ? formatUsd(collateralUsd) : "—"}</strong>
          </p>
          {collateral.holdings.length ? (
            <table className="w-full text-left text-sm">
              <thead className="text-white/55">
                <tr>
                  <th scope="col" className="pb-2">Asset</th>
                  <th scope="col" className="pb-2 text-right">Deposited</th>
                  <th scope="col" className="pb-2 text-right">Value</th>
                </tr>
              </thead>
              <tbody>
                {collateral.holdings.map((holding) => (
                  <tr key={holding.asset} className="border-t border-white/15">
                    <td className="py-2"><span className="inline-flex items-center gap-2">
                      <AssetIcon symbol={holding.symbol} asset={holding.asset} size={24} />
                      {holding.symbol}
                    </span></td>
                    <td className="text-right tabular-nums">{formatAmount(holding.amount)}</td>
                    <td className="text-right tabular-nums">{holding.valueUsd == null ? "Price unavailable" : formatUsd(holding.valueUsd)}
                      {holding.cached && holding.price && <span className="block text-xs text-white/50">Stale price · <RelativeTime at={holding.price.timestamp} /></span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : <p className="text-sm text-white/55">No collateral deposited.</p>}
          {collateral.holdings.length > 0 && (
            <dl className="grid grid-cols-2 gap-3 border-t border-white/15 pt-3 text-sm">
              <div><dt className="text-white/60">Maximum LTV</dt><dd>{(pos.maxLtvBps / 100).toFixed(0)}%</dd></div>
              <div><dt className="text-white/60">Liquidation threshold</dt><dd>{(pos.liquidationThresholdBps / 100).toFixed(0)}%</dd></div>
            </dl>
          )}
        </GlassCard>
      </div>
    </div>
  );
}
