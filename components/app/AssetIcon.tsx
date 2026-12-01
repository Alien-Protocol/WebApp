"use client";

import { useState, type ComponentType, type ReactNode } from "react";
import { TokenEURC, TokenUSDC, TokenXLM } from "@web3icons/react";
import { TokenIcon } from "@web3icons/react/dynamic";
import { tokens } from "@web3icons/common";
import { TbillLogo, TinvLogo, TreitLogo } from "@/components/app/TokenLogos";
import { useAssetLogos } from "@/hooks/useAssetLogos";
import { cn } from "@/lib/utils";

type Web3Icon = ComponentType<{
  size?: number | string;
  variant?: "mono" | "branded" | "background";
  className?: string;
}>;

type Web3Entry = {
  Icon: Web3Icon;
  /** XLM branded mark is black — use background on dark UI. */
  variant: "mono" | "branded" | "background";
};

const WEB3_ICONS: Record<string, Web3Entry> = {
  USDC: { Icon: TokenUSDC, variant: "branded" },
  XLM: { Icon: TokenXLM, variant: "background" },
  EURC: { Icon: TokenEURC, variant: "branded" },
};

const RWA_FALLBACK: Record<string, (size: number) => ReactNode> = {
  tBILL: (s) => <TbillLogo size={s} />,
  tREIT: (s) => <TreitLogo size={s} />,
  tINV: (s) => <TinvLogo size={s} />,
};

const TOKEN_VARIANTS = new Map(tokens.map(token => [token.symbol.toUpperCase(),
  token.variants.includes("branded") ? "branded" : token.variants.includes("mono") ? "mono" : "background"] as const));

export function AssetIcon({
  symbol,
  asset,
  size = 36,
}: {
  symbol: string;
  asset?: string;
  size?: number;
}) {
  const logos = useAssetLogos();
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const url = asset ? logos[asset] : undefined;
  const web3 = WEB3_ICONS[symbol];
  const rwa = RWA_FALLBACK[symbol];
  const fallback = <span className="grid h-full w-full place-items-center bg-white font-sans text-[11px] font-bold text-black">{symbol.slice(0, 2).toUpperCase()}</span>;

  return (
    <span
      className={cn(
        "inline-grid shrink-0 place-items-center overflow-hidden rounded-full ring-1 ring-white/30",
      )}
      style={{ width: size, height: size }}
      title={symbol}
    >
      {url && failedUrl !== url ? (
        // CoinGecko or issuer art is tied to a specific contract ID.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={url} alt="" width={size} height={size} className="h-full w-full object-cover" onError={() => setFailedUrl(url)} />
      ) : web3 ? (
        <web3.Icon
          size={size}
          variant={web3.variant}
          className="h-full w-full"
        />
      ) : rwa ? (
        rwa(size)
      ) : (
        <TokenIcon key={symbol} symbol={symbol} size={size} variant={TOKEN_VARIANTS.get(symbol.toUpperCase()) ?? "branded"} className="h-full w-full" fallback={fallback} />
      )}
    </span>
  );
}
