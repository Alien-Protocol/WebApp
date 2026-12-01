"use client";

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
import { formatAmount, formatUsd, parseAmount, truncateAddress } from "@/lib/format";
import { ADDRESSES, MIN_COLLATERAL_RATIO } from "@/lib/protocol/constants";
import { isWithdrawalSafeCalc, priceOf } from "@/lib/protocol/math";
import { collateralDisplay, derivePosition } from "@/lib/protocol/selectors";
import { vault } from "@/lib/protocol";
import { useState } from "react";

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
  const px = priceOf(symbol, state.prices)?.price;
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

  const safe = isWithdrawalSafeCalc(state.holdings[user] ?? {}, symbol, n, debt, state.prices, state.assets);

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
          <Tabs defaultValue="deposit" onValueChange={() => setAmount("")} className="gap-4">
            <TabsList className="grid w-full grid-cols-2 gap-0">
              <TabsTrigger value="deposit">Deposit</TabsTrigger>
              <TabsTrigger value="withdraw">Withdraw</TabsTrigger>
            </TabsList>

            <label className="block text-sm text-white/75">
              Collateral asset
              <select
                title={selectedAsset?.asset}
                value={symbol}
                onChange={(e) => {
                  setSymbol(e.target.value);
                  setAmount("");
                }}
                className="mt-1 w-full border glass-field px-3 py-2 font-exo text-white focus-visible:outline-white"
              >
                {supported.map((a) => (
                  <option key={a.symbol} value={a.symbol}>
                    {a.symbol} · {truncateAddress(a.asset)}
                  </option>
                ))}
              </select>
            </label>

            <TabsContent value="deposit" className="mt-0 space-y-4">
              {depositPaused ? (
                <p className="border border-white/40 bg-white/[0.04] px-3 py-2 font-exo text-sm text-white">
                  Vault paused: deposit
                </p>
              ) : null}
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
              {px == null && <p className="text-xs text-white/60">Price unavailable</p>}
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
              {withdrawPaused ? (
                <p className="border border-white/40 bg-white/[0.04] px-3 py-2 font-exo text-sm text-white">
                  Vault paused: withdraw
                </p>
              ) : null}
              <p className="text-xs text-white/45">
                Posted {formatAmount(held)} {symbol}
              </p>
              <AmountInput
                symbol={symbol}
                asset={selectedAsset?.asset}
                value={amount}
                onChange={setAmount}
                maxLabel="Posted collateral"
                max={held}
                usdPrice={px}
                disabled={withdrawPaused}
              />
              {!safe && n > 0 ? (
                <p className="border border-white/50 bg-white/[0.06] px-3 py-2 font-exo text-sm text-white">
                  Remaining collateral would fall below 110% of debt (
                  {MIN_COLLATERAL_RATIO * 100}% min ratio). Withdraw is blocked.
                </p>
              ) : null}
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
          {health != null ? <HealthFactorGauge hf={health} size={88} /> : <p>Health factor unavailable</p>}
          <p className="flex flex-wrap items-baseline justify-between gap-2 border-t border-white/15 pt-4 text-sm text-white/65">
            <span>{collateral.estimated ? "Estimated collateral" : "Collateral"}</span> <strong className="text-xl tabular-nums text-white">{collateralUsd != null ? formatUsd(collateralUsd) : "Unavailable"}</strong>
          </p>
          {collateral.holdings.length ? (
            <table className="w-full text-left text-sm">
              <thead className="text-white/55">
                <tr>
                  <th scope="col" className="pb-2">Asset</th>
                  <th scope="col" className="pb-2 text-right">Posted</th>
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
                    <td className="text-right tabular-nums">{holding.valueUsd == null ? "Unavailable" : formatUsd(holding.valueUsd)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : <p className="text-sm text-white/55">No collateral posted.</p>}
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
