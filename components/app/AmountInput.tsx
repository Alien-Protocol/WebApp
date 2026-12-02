"use client";

import { useId } from "react";
import { AssetIcon } from "@/components/app/AssetIcon";
import { formatAmount, formatUsd } from "@/lib/format";
import { cn } from "@/lib/utils";

export function AmountInput({
  value,
  onChange,
  max,
  maxValue,
  maxLabel,
  usdPrice,
  disabled,
  symbol,
  asset,
}: {
  value: string;
  onChange: (v: string) => void;
  max?: number;
  maxValue?: string;
  maxLabel: string;
  usdPrice?: number;
  disabled?: boolean;
  symbol: string;
  asset?: string;
}) {
  const inputId = useId();
  const n = Number(value.replace(/,/g, "")) || 0;
  const usd = usdPrice != null ? n * usdPrice : undefined;
  return (
    <div
      className={cn(
        "glass-field border p-3",
        disabled && "opacity-50",
      )}
    >
      <label htmlFor={inputId} className="mb-1 block text-sm text-white/75">Amount</label>
      <div className="flex items-center justify-between gap-3">
        <input
          id={inputId}
          inputMode="decimal"
          disabled={disabled}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder="0.00"
          aria-label={`Amount in ${symbol}`}
          className="min-w-0 w-full bg-transparent font-exo text-2xl font-semibold tabular-nums text-white outline-none placeholder:text-white/55"
        />
        <span className="inline-flex shrink-0 items-center gap-2">
          <AssetIcon symbol={symbol} asset={asset} size={22} />
          <span className="font-orbitron text-[12px] font-semibold uppercase tracking-wider text-white">
            {symbol}
          </span>
        </span>
      </div>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 font-exo text-sm text-white/75">
        <span className="tabular-nums">
          {usd != null ? formatUsd(usd) : "—"}
        </span>
        <span className="flex min-w-0 flex-wrap items-center gap-2">
          {max != null ? (
            <>
              <span className="tabular-nums">{maxLabel}: {formatAmount(max)} {symbol}</span>
              <button
                type="button"
                className="min-h-11 px-2 sm:min-h-7 sm:px-1 font-semibold text-white underline underline-offset-4 hover:text-white/80 focus-visible:outline-2 disabled:opacity-50"
                disabled={disabled}
                onClick={() => onChange(maxValue ?? max.toLocaleString("en-US", { useGrouping: false, maximumFractionDigits: 20 }))}
              >
                Max
              </button>
            </>
          ) : null}
        </span>
      </div>
    </div>
  );
}
